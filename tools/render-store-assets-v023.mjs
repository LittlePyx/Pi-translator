import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'store-assets', 'chrome-v0.23.0-2026-12-17');
const RAW_DIR = path.join(OUT_DIR, '_raw');
const LEGACY_V19_DIR = path.join(ROOT, 'store-assets', 'edge-v0.19.0-2026-11-17');
const EXT_DIR = path.join(ROOT, '.output', 'chrome-mv3');

async function toDataUri(filePath) {
  const buf = await readFile(filePath);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

async function captureLiveV021Ui() {
  const tempProfile = await mkdtemp(path.join(tmpdir(), 'pi-chrome-store-shot-'));
  const context = await chromium.launchPersistentContext(tempProfile, {
    headless: false,
    locale: 'zh-CN',
    deviceScaleFactor: 2,
    viewport: { width: 1280, height: 860 },
    args: [
      `--disable-extensions-except=${EXT_DIR}`,
      `--load-extension=${EXT_DIR}`,
      '--no-first-run',
      '--no-default-browser-check',
    ],
  });

  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15_000 });
    const extensionId = new URL(worker.url()).host;

    const fulfillMockApi = async (route) => {
      const req = route.request();
      if (req.url().endsWith('/models')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: [
              { id: 'qwen3.7-plus' },
              { id: 'qwen-plus' },
              { id: 'deepseek-v3.2' },
            ],
          }),
        });
        return;
      }
      let tokens = [];
      try {
        const body = req.postDataJSON();
        const userMsg = body?.messages?.find((m) => m.role === 'user' && typeof m.content === 'string')?.content ?? '{}';
        const parsed = JSON.parse(userMsg);
        if (Array.isArray(parsed.requiredPlaceholderTokens)) tokens = parsed.requiredPlaceholderTokens;
      } catch {}
      const tokStr = tokens.length ? ` ${tokens.join(' ')}` : '';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  translation: `归一化流可精确近似后验分布${tokStr}。`,
                  detectedLanguage: 'en',
                  warnings: [],
                  segments: [],
                }),
              },
            },
          ],
        }),
      });
    };

    await context.route('https://**/compatible-mode/v1/**', fulfillMockApi);
    await context.route('https://www.overleaf.com/pi-store-api/**', fulfillMockApi);

    // 1. Capture Onboarding Step 3 (with 1-click multimodal vision pairing checked)
    const optionsPage = await context.newPage();
    await optionsPage.setViewportSize({ width: 1120, height: 820 });
    await optionsPage.addInitScript(() => {
      chrome.permissions.request = async () => true;
      chrome.permissions.contains = async () => true;
    });
    await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
    const dialog = optionsPage.locator('#onboarding-dialog');
    await dialog.waitFor({ state: 'visible' });

    await optionsPage.locator('#onboarding-purpose > summary').click();
    await optionsPage.locator('[name="onboarding-purpose-choice"][value="daily"]').check();
    await optionsPage.locator('[name="onboarding-purpose-choice"][value="research"]').check();
    await optionsPage.locator('#onboarding-purpose > summary').click();

    const presetOptions = await optionsPage.locator('#onboarding-preset option').evaluateAll((opts) =>
      opts.map((o) => ({ value: o.getAttribute('value'), text: o.textContent })),
    );
    const qwenPreset = presetOptions.find((o) => /qwen|bailian|百炼|通义/i.test(`${o.value} ${o.text}`));
    if (qwenPreset?.value) {
      await optionsPage.locator('#onboarding-preset').selectOption(qwenPreset.value);
    } else {
      await optionsPage.locator('#onboarding-preset').selectOption('custom');
      await optionsPage.locator('#onboarding-base-url').fill('https://www.overleaf.com/pi-store-api');
    }
    if (await optionsPage.locator('#onboarding-base-url').isVisible()) {
      await optionsPage.locator('#onboarding-base-url').fill('https://www.overleaf.com/pi-store-api');
    }
    await optionsPage.locator('#onboarding-api-key').fill('demo-pi-translator-key-2026');
    await optionsPage.locator('#onboarding-next').click();

    await optionsPage.locator('#onboarding-vision-sync-row').waitFor({ state: 'visible' });
    await optionsPage.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await optionsPage.waitForTimeout(250);
    await dialog.screenshot({ path: path.join(RAW_DIR, 'onboarding-step3.png') });

    // Finish onboarding so Popup is in ready state
    await optionsPage.locator('#onboarding-next').click();
    await optionsPage.locator('#onboarding-success').waitFor({ state: 'visible' });
    await optionsPage.locator('#onboarding-next').click();

    // 2. Capture lightweight 1-screen Chrome Popup on an English webpage tab
    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 320, height: 520 });
    await popupPage.addInitScript(() => {
      chrome.tabs.query = async () => [
        {
          id: 101,
          windowId: 1,
          active: true,
          url: 'https://missing.csail.mit.edu/2026/version-control/',
          title: 'Version Control (Git) · Missing Semester',
        },
      ];
      chrome.tabs.sendMessage = async () => ({ ok: true, state: 'idle' });
    });
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.locator('#quick-actions:not([data-primary="loading"])').waitFor({ timeout: 10_000 });
    await popupPage.waitForTimeout(250);
    const mainHeight = await popupPage.locator('main').evaluate((el) => Math.ceil(el.getBoundingClientRect().bottom + 10));
    await popupPage.setViewportSize({ width: 320, height: Math.max(240, Math.min(mainHeight, 340)) });
    await popupPage.waitForTimeout(120);
    await popupPage.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await popupPage.screenshot({ path: path.join(RAW_DIR, 'popup-v021.png') });

    // 3. Capture purpose-framed 2x Retina REAL live v0.21.0 Overleaf + Paper Bilingual split scene for 440x280 Small Promo
    await context.route('https://www.overleaf.com/project/pi-small-promo-demo', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 780px; height: 274px; overflow: hidden; background: #F4F6F9; font-family: "Segoe UI", system-ui, sans-serif; }
    .split { display: grid; grid-template-columns: 454px 326px; width: 780px; height: 274px; }
    .editor {
      background: #FFFFFF;
      border-right: 1px solid #E2E8F0;
      padding: 10px 14px;
      font-family: "Consolas", "Cascadia Mono", monospace;
      font-size: 12.5px;
      line-height: 1.5;
      color: #1E293B;
    }
    .ln { color: #94A3B8; display: inline-block; width: 18px; user-select: none; font-size: 11px; }
    .cmd { color: #1D4ED8; font-weight: 600; }
    .math { color: #15803D; font-weight: 600; }
    .comment { color: #64748B; }
    .paper-wrap {
      background: #EEF2F6;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
    }
    .paper {
      flex: 1;
      background: #FFFFFF;
      border: 1px solid #DCE3EC;
      border-radius: 6px;
      box-shadow: 0 2px 8px rgba(15,23,42,0.05);
      padding: 12px 14px;
      font-family: "Times New Roman", Georgia, serif;
      color: #0F172A;
    }
    .paper-h { font-size: 13.5px; font-weight: 700; margin-bottom: 6px; font-family: "Times New Roman", serif; }
    .paper-p { font-size: 11.5px; line-height: 1.45; color: #334155; }
    .paper-eq {
      margin: 9px 0;
      text-align: center;
      font-style: italic;
      font-size: 12.5px;
      color: #0F172A;
      font-weight: 600;
    }
    .paper-bi {
      margin-top: 9px;
      padding: 6px 9px;
      border-left: 3px solid #3B4FE4;
      background: #F5F7FF;
      font-family: "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
      font-size: 11.5px;
      line-height: 1.48;
      color: #1E293B;
      border-radius: 0 4px 4px 0;
    }
  </style>
</head>
<body>
  <div class="split">
    <div class="editor">
      <div><span class="ln">4</span><span class="cmd">\\section</span>{Variational Inference}</div>
      <div><span class="ln">5</span><span id="promo-src">Normalizing flows approximate <span class="math">$q(z|x)$</span> accurately.</span></div>
      <div><span class="ln">6</span><span class="comment">% Preserves LaTeX math, \\cite{} &amp; macros</span></div>
    </div>
    <div class="paper-wrap">
      <div class="paper">
        <div class="paper-h">3. Normalizing Flows</div>
        <div class="paper-p">Invertible mappings transform simple densities into rich posteriors:</div>
        <div class="paper-eq">q(z') = q(z) |det &part;f / &part;z|<sup>&minus;1</sup></div>
        <div class="paper-bi">可逆映射将简单分布变换为复杂后验分布 <i>q(z|x)</i>。</div>
      </div>
    </div>
  </div>
</body>
</html>`,
      });
    });

    const promoScene = await context.newPage();
    await promoScene.setViewportSize({ width: 780, height: 274 });
    await promoScene.goto('https://www.overleaf.com/project/pi-small-promo-demo', { waitUntil: 'load' });
    await promoScene.locator('#tex-selection-translator-root').waitFor({ state: 'attached', timeout: 10_000 });
    await promoScene.evaluate(() => {
      const el = document.getElementById('promo-src');
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 180, clientY: 42 }));
    });
    await promoScene.locator('#tex-selection-translator-root .trigger').click();
    await promoScene.locator('#tex-selection-translator-root .body').waitFor({ state: 'visible', timeout: 10_000 });
    await promoScene.waitForTimeout(350);
    await promoScene.screenshot({ path: path.join(RAW_DIR, 'small-promo-scene-2x.png') });
  } finally {
    await context.close();
    await rm(tempProfile, { recursive: true, force: true }).catch(() => {});
  }
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgba(buf) {
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!buf.subarray(0, 8).equals(PNG_SIG)) throw new Error('Invalid PNG signature');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatParts = [];
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') break;
  }
  const bpp = colorType === 6 ? 4 : 3;
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG colorType=${colorType} bitDepth=${bitDepth}`);
  }
  const raw = inflateSync(Buffer.concat(idatParts));
  const stride = width * bpp;
  const recon = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (1 + stride)];
    const rowIn = y * (1 + stride) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const bVal = raw[rowIn + x];
      const a = x >= bpp ? recon[rowOut + x - bpp] : 0;
      const b = y > 0 ? recon[rowOut - stride + x] : 0;
      const c = x >= bpp && y > 0 ? recon[rowOut - stride + x - bpp] : 0;
      let v = bVal;
      if (filter === 1) v = (bVal + a) & 0xff;
      else if (filter === 2) v = (bVal + b) & 0xff;
      else if (filter === 3) v = (bVal + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) v = (bVal + paethPredictor(a, b, c)) & 0xff;
      recon[rowOut + x] = v;
    }
  }
  if (bpp === 4) return { width, height, rgba: recon };
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4] = recon[i * 3];
    rgba[i * 4 + 1] = recon[i * 3 + 1];
    rgba[i * 4 + 2] = recon[i * 3 + 2];
    rgba[i * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

function encodePngRgb24(width, height, rgbBuf) {
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const strideRgb = width * 3;
  const raw = Buffer.alloc(height * (1 + strideRgb));
  for (let y = 0; y < height; y += 1) {
    raw[y * (1 + strideRgb)] = 0;
    rgbBuf.copy(raw, y * (1 + strideRgb) + 1, y * strideRgb, (y + 1) * strideRgb);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    PNG_SIG,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', deflateSync(raw, { level: 9 })),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function lanczosKernel(x, a = 3) {
  if (x === 0) return 1;
  if (Math.abs(x) >= a) return 0;
  const pix = Math.PI * x;
  return (a * Math.sin(pix) * Math.sin(pix / a)) / (pix * pix);
}

async function resizePngLanczosSharpenedDataUri(filePath, dstW, dstH, sharpenAmount = 0.28) {
  const { width: srcW, height: srcH, rgba } = decodePngRgba(await readFile(filePath));
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;
  const a = 3;

  // Horizontal pass -> float RGB
  const tmp = new Float32Array(dstW * srcH * 3);
  const supportX = Math.max(1, scaleX) * a;
  for (let dx = 0; dx < dstW; dx += 1) {
    const center = (dx + 0.5) * scaleX - 0.5;
    const left = Math.max(0, Math.floor(center - supportX));
    const right = Math.min(srcW - 1, Math.ceil(center + supportX));
    const weights = [];
    let wSum = 0;
    for (let sx = left; sx <= right; sx += 1) {
      const w = lanczosKernel((sx - center) / Math.max(1, scaleX), a);
      weights.push(w);
      wSum += w;
    }
    for (let sy = 0; sy < srcH; sy += 1) {
      let r = 0, g = 0, b = 0;
      const rowBase = sy * srcW * 4;
      for (let i = 0; i < weights.length; i += 1) {
        const idx = rowBase + (left + i) * 4;
        const w = weights[i] / wSum;
        r += rgba[idx] * w;
        g += rgba[idx + 1] * w;
        b += rgba[idx + 2] * w;
      }
      const outIdx = (sy * dstW + dx) * 3;
      tmp[outIdx] = r;
      tmp[outIdx + 1] = g;
      tmp[outIdx + 2] = b;
    }
  }

  // Vertical pass -> float RGB
  const dstFloat = new Float32Array(dstW * dstH * 3);
  const supportY = Math.max(1, scaleY) * a;
  for (let dy = 0; dy < dstH; dy += 1) {
    const center = (dy + 0.5) * scaleY - 0.5;
    const top = Math.max(0, Math.floor(center - supportY));
    const bottom = Math.min(srcH - 1, Math.ceil(center + supportY));
    const weights = [];
    let wSum = 0;
    for (let sy = top; sy <= bottom; sy += 1) {
      const w = lanczosKernel((sy - center) / Math.max(1, scaleY), a);
      weights.push(w);
      wSum += w;
    }
    for (let dx = 0; dx < dstW; dx += 1) {
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < weights.length; i += 1) {
        const idx = ((top + i) * dstW + dx) * 3;
        const w = weights[i] / wSum;
        r += tmp[idx] * w;
        g += tmp[idx + 1] * w;
        b += tmp[idx + 2] * w;
      }
      const outIdx = (dy * dstW + dx) * 3;
      dstFloat[outIdx] = r;
      dstFloat[outIdx + 1] = g;
      dstFloat[outIdx + 2] = b;
    }
  }

  // Mild 3x3 unsharp mask to keep UI text crisp after 3.4x downsample
  const rgbOut = Buffer.alloc(dstW * dstH * 3);
  for (let y = 0; y < dstH; y += 1) {
    for (let x = 0; x < dstW; x += 1) {
      const idx = (y * dstW + x) * 3;
      for (let c = 0; c < 3; c += 1) {
        const center = dstFloat[idx + c];
        const up = dstFloat[(Math.max(0, y - 1) * dstW + x) * 3 + c];
        const dn = dstFloat[(Math.min(dstH - 1, y + 1) * dstW + x) * 3 + c];
        const lf = dstFloat[(y * dstW + Math.max(0, x - 1)) * 3 + c];
        const rt = dstFloat[(y * dstW + Math.min(dstW - 1, x + 1)) * 3 + c];
        const blur = (center * 4 + up + dn + lf + rt) / 8;
        const val = Math.round(center + sharpenAmount * (center - blur));
        rgbOut[idx + c] = Math.max(0, Math.min(255, val));
      }
    }
  }
  const pngBuf = encodePngRgb24(dstW, dstH, rgbOut);
  return `data:image/png;base64,${pngBuf.toString('base64')}`;
}

async function convertPngsTo24BitRgb(directory, filenames) {
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const name of filenames) {
    const fullPath = path.join(directory, name);
    const buf = await readFile(fullPath);
    if (!buf.subarray(0, 8).equals(PNG_SIG)) throw new Error(`Not a PNG: ${name}`);

    let offset = 8;
    let width = 0;
    let height = 0;
    let bitDepth = 0;
    let colorType = 0;
    const idatParts = [];

    while (offset < buf.length) {
      const length = buf.readUInt32BE(offset);
      const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
      const data = buf.subarray(offset + 8, offset + 8 + length);
      offset += 12 + length;

      if (type === 'IHDR') {
        width = data.readUInt32BE(0);
        height = data.readUInt32BE(4);
        bitDepth = data[8];
        colorType = data[9];
      } else if (type === 'IDAT') {
        idatParts.push(data);
      } else if (type === 'IEND') {
        break;
      }
    }

    if (colorType === 2 && bitDepth === 8) continue; // Already 24-bit RGB
    if (colorType !== 6 || bitDepth !== 8) {
      throw new Error(`Unexpected PNG format in ${name}: colorType=${colorType}, bitDepth=${bitDepth}`);
    }

    const rawRgba = inflateSync(Buffer.concat(idatParts));
    const bpp = 4;
    const strideRgba = width * bpp;
    const strideRgb = width * 3;
    const reconRgba = Buffer.alloc(height * strideRgba);
    const outRawRgb = Buffer.alloc(height * (1 + strideRgb));

    for (let y = 0; y < height; y += 1) {
      const filter = rawRgba[y * (1 + strideRgba)];
      const rowIn = y * (1 + strideRgba) + 1;
      const rowRecon = y * strideRgba;

      for (let x = 0; x < strideRgba; x += 1) {
        const rawByte = rawRgba[rowIn + x];
        const a = x >= bpp ? reconRgba[rowRecon + x - bpp] : 0;
        const b = y > 0 ? reconRgba[rowRecon - strideRgba + x] : 0;
        const c = x >= bpp && y > 0 ? reconRgba[rowRecon - strideRgba + x - bpp] : 0;
        let val = rawByte;
        if (filter === 1) val = (rawByte + a) & 0xff;
        else if (filter === 2) val = (rawByte + b) & 0xff;
        else if (filter === 3) val = (rawByte + ((a + b) >> 1)) & 0xff;
        else if (filter === 4) val = (rawByte + paethPredictor(a, b, c)) & 0xff;
        reconRgba[rowRecon + x] = val;
      }

      const outRowStart = y * (1 + strideRgb);
      outRawRgb[outRowStart] = 0; // Filter type 0 (None) — crisp, exact pixels
      for (let px = 0; px < width; px += 1) {
        const r = reconRgba[rowRecon + px * 4];
        const g = reconRgba[rowRecon + px * 4 + 1];
        const b = reconRgba[rowRecon + px * 4 + 2];
        const alpha = reconRgba[rowRecon + px * 4 + 3] / 255;
        outRawRgb[outRowStart + 1 + px * 3] = Math.round(r * alpha + 255 * (1 - alpha));
        outRawRgb[outRowStart + 1 + px * 3 + 1] = Math.round(g * alpha + 255 * (1 - alpha));
        outRawRgb[outRowStart + 1 + px * 3 + 2] = Math.round(b * alpha + 255 * (1 - alpha));
      }
    }

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // 8 bits per channel
    ihdr[9] = 2; // Color type 2 = 24-bit Truecolor RGB (no alpha)
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const compressedRgb = deflateSync(outRawRgb, { level: 9 });
    const outPng = Buffer.concat([
      PNG_SIG,
      makePngChunk('IHDR', ihdr),
      makePngChunk('IDAT', compressedRgb),
      makePngChunk('IEND', Buffer.alloc(0)),
    ]);
    await writeFile(fullPath, outPng);
  }
}

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    font-family: "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Segoe UI", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
    color: #131C2E;
    background: #F4F6FA;
  }
  .stage {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background:
      radial-gradient(820px 480px at 12% 8%, rgba(69, 92, 233, 0.085), transparent 62%),
      radial-gradient(760px 500px at 88% 92%, rgba(36, 132, 118, 0.07), transparent 64%),
      linear-gradient(160deg, #F8FAFD 0%, #EFF3F9 56%, #EBF0F7 100%);
  }
  .stage::before {
    content: "";
    position: absolute;
    inset: 0;
    background-image: radial-gradient(rgba(25, 39, 74, 0.045) 1px, transparent 1px);
    background-size: 24px 24px;
    mask-image: linear-gradient(180deg, rgba(0,0,0,0.55), rgba(0,0,0,0.08));
    pointer-events: none;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 5px 12px;
    border-radius: 999px;
    background: rgba(45, 62, 158, 0.08);
    border: 1px solid rgba(45, 62, 158, 0.16);
    color: #27388A;
    font-size: 12.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .pill-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #3B52E6;
  }
  .pill-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .pill-en {
    font-size: 12px;
    font-weight: 600;
    color: #556684;
    letter-spacing: 0.01em;
  }
  .slide-header {
    position: relative;
    z-index: 3;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 24px 52px 16px;
    gap: 24px;
  }
  .slide-title-group {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .slide-title {
    font-size: 27px;
    font-weight: 800;
    letter-spacing: -0.025em;
    color: #121B2D;
    line-height: 1.22;
  }
  .slide-caption {
    font-size: 13.5px;
    color: #4D5C77;
    line-height: 1.55;
    max-width: 530px;
    text-align: right;
  }
  .browser-frame {
    position: relative;
    z-index: 2;
    background: #FFFFFF;
    border-radius: 16px;
    border: 1px solid rgba(19, 28, 46, 0.11);
    box-shadow:
      0 24px 60px rgba(16, 26, 50, 0.12),
      0 5px 16px rgba(16, 26, 50, 0.05);
    overflow: hidden;
  }
  .browser-bar {
    height: 34px;
    background: linear-gradient(180deg, #F9FAFC 0%, #F1F4F9 100%);
    border-bottom: 1px solid rgba(19, 28, 46, 0.08);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 14px;
  }
  .dots {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .dots span {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #D5DCE8;
  }
  .dots span:nth-child(1) { background: #F28B82; }
  .dots span:nth-child(2) { background: #FBBC04; }
  .dots span:nth-child(3) { background: #81C995; }
  .address-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 3px 14px;
    border-radius: 999px;
    background: #FFFFFF;
    border: 1px solid rgba(19, 28, 46, 0.08);
    color: #51607A;
    font-size: 11.5px;
    font-weight: 500;
  }
  .ext-pin {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 9px;
    border-radius: 8px;
    background: rgba(45, 62, 158, 0.09);
    color: #263686;
    font-size: 11px;
    font-weight: 700;
  }
  .ext-pin img {
    width: 13px;
    height: 13px;
    object-fit: contain;
  }
  .floating-card {
    background: #FFFFFF;
    border-radius: 14px;
    border: 1px solid rgba(19, 28, 46, 0.13);
    box-shadow:
      0 26px 58px rgba(15, 24, 48, 0.20),
      0 6px 18px rgba(15, 24, 48, 0.08);
    overflow: hidden;
  }
`;

async function main() {
  await mkdir(RAW_DIR, { recursive: true });
  console.log('1. Capturing live Chrome v0.21.0 UI components...');
  await captureLiveV021Ui();

  const [
    piLogo,
    teamLogo,
    rawPopup,
    rawOnboarding3,
    smallPromoSceneCrisp,
    shotWebSel,
    shotWebBi,
    shotOverleaf,
    shotPdfFormula,
    shotTerms,
  ] = await Promise.all([
    toDataUri(path.join(ROOT, 'public', 'brand', 'pi_logo.png')),
    toDataUri(path.join(ROOT, 'public', 'brand', 'team_logo.png')),
    toDataUri(path.join(RAW_DIR, 'popup-v021.png')),
    toDataUri(path.join(RAW_DIR, 'onboarding-step3.png')),
    resizePngLanczosSharpenedDataUri(path.join(RAW_DIR, 'small-promo-scene-2x.png'), 392, 138, 0.34),
    toDataUri(path.join(LEGACY_V19_DIR, '01-web-selection.png')),
    toDataUri(path.join(LEGACY_V19_DIR, '02-web-bilingual.png')),
    toDataUri(path.join(LEGACY_V19_DIR, '04-overleaf.png')),
    toDataUri(path.join(LEGACY_V19_DIR, '08-formula-selection.png')),
    toDataUri(path.join(LEGACY_V19_DIR, '05-document-terms.png')),
  ]);

  const specs = [
    // 1. Small Promo Tile (440x280) — Real live v0.21.0 Overleaf + Paper Bilingual split scene, Lanczos-3 sharpened to exact 392x134 1:1 pixels
    {
      filename: 'small-promo-440x280.png',
      width: 440,
      height: 280,
      html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
        .brand-row { display:flex; align-items:center; justify-content:space-between; padding: 17px 24px 0; position:relative; z-index:3; }
        .brand-left { display:flex; align-items:center; gap:10px; }
        .logo-box { width:34px; height:34px; border-radius:10px; background:#FFFFFF; border:1px solid rgba(19,28,46,0.12); box-shadow:0 4px 12px rgba(24,36,74,0.08); display:grid; place-items:center; }
        .logo-box img { width:20px; height:20px; object-fit:contain; }
        .brand-title { font-size:18px; font-weight:800; letter-spacing:-0.02em; color:#0F172A; }
        .mini-tag { font-size:11px; font-weight:700; color:#27388A; background:rgba(45,62,158,0.09); border:1px solid rgba(45,62,158,0.18); padding:3px 10px; border-radius:999px; }
        .copy { padding: 9px 24px 0; position:relative; z-index:3; }
        .copy h1 { font-size:23.5px; font-weight:800; letter-spacing:-0.02em; color:#0F172A; line-height:1.2; }
        .copy p { margin-top:4px; font-size:12.5px; font-weight:600; color:#3E4E68; }
        .real-scene-frame {
          position: absolute;
          left: 24px;
          top: 127px;
          width: 392px;
          height: 138px;
          border-radius: 11px;
          overflow: hidden;
          border: 1px solid rgba(15, 23, 42, 0.13);
          box-shadow: 0 14px 32px rgba(15, 24, 48, 0.13), 0 3px 10px rgba(15, 24, 48, 0.06);
          background: #FFFFFF;
          z-index: 2;
        }
        .real-scene-frame img {
          width: 392px;
          height: 138px;
          display: block;
          image-rendering: pixelated;
        }
      </style></head><body>
        <main class="stage">
          <div class="brand-row">
            <div class="brand-left">
              <span class="logo-box"><img src="${piLogo}"></span>
              <span class="brand-title">Pi Translator</span>
            </div>
            <span class="mini-tag">Zero-Key &amp; BYOK</span>
          </div>
          <div class="copy">
            <h1>网页与论文，划词即译</h1>
            <p>Web Bilingual · Overleaf LaTeX · Academic PDF</p>
          </div>
          <div class="real-scene-frame">
            <img src="${smallPromoSceneCrisp}">
          </div>
        </main>
      </body></html>`,
    },

    // 2. Large Marquee Promo Tile (1400x560) — Clean unoccluded hero showcase
    {
      filename: 'large-promo-1400x560.png',
      width: 1400,
      height: 560,
      html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
        .left-col { position:absolute; left:68px; top:56px; bottom:52px; width:476px; z-index:3; display:flex; flex-direction:column; justify-content:space-between; }
        .logo-box { width:50px; height:50px; border-radius:14px; background:#FFFFFF; border:1px solid rgba(19,28,46,0.10); box-shadow:0 10px 24px rgba(24,36,74,0.10); display:grid; place-items:center; }
        .logo-box img { width:31px; height:31px; object-fit:contain; }
        .hero-h1 { font-size:43px; font-weight:800; line-height:1.18; letter-spacing:-0.03em; color:#121B2D; margin-top:22px; }
        .hero-sub { font-size:16px; line-height:1.62; color:#4B5A75; margin-top:14px; }
        .chip-grid { display:flex; flex-wrap:wrap; gap:8px; margin-top:20px; }
        .f-chip { padding:6px 13px; border-radius:999px; background:#FFFFFF; border:1px solid rgba(19,28,46,0.10); box-shadow:0 2px 6px rgba(19,28,46,0.04); font-size:13px; font-weight:600; color:#23304A; }
        .trust-bar { display:flex; align-items:center; gap:14px; padding-top:14px; border-top:1px solid rgba(19,28,46,0.08); color:#5B6A84; font-size:12.5px; font-weight:600; }
        .trust-bar img { height:24px; width:auto; object-fit:contain; filter: brightness(0.35) saturate(1.2); opacity:0.82; }
      </style></head><body>
        <main class="stage">
          <section class="left-col">
            <div>
              <div style="display:flex; align-items:center; gap:14px;">
                <span class="logo-box"><img src="${piLogo}"></span>
                <div>
                  <div style="font-size:26px; font-weight:800; letter-spacing:-0.025em;">Pi Translator</div>
                  <div style="font-size:12px; font-weight:700; color:#2D3F96; margin-top:2px;">Bilingual Web · Overleaf LaTeX · Academic PDF Reader</div>
                </div>
              </div>
              <h1 class="hero-h1">日常网页轻量即译<br>科研论文原文旁精读</h1>
              <p class="hero-sub">零 Key 端侧秒查起步，自备 API 释放全文精译；读论文与写 LaTeX 时，双栏重排、交叉引用微预览与公式保护自动就位。</p>
              <div class="chip-grid">
                <span class="f-chip">零 Key 端侧秒查 &amp; 双向互译</span>
                <span class="f-chip">Overleaf 学术润色（锁 LaTeX）</span>
                <span class="f-chip">PDF 交叉引用悬停微预览</span>
                <span class="f-chip">多出处生词本 &amp; 自备 API</span>
              </div>
            </div>
            <div class="trust-bar">
              <img src="${teamLogo}">
              <span>零中转服务器  ·  本地隐私优先  ·  5 语种商店支持</span>
            </div>
          </section>

          <!-- Clean unoccluded 16:10 real Pi PDF bilingual + formula selection window -->
          <div class="browser-frame" style="position:absolute; right:52px; top:43px; width:736px; height:488px;">
            <div class="browser-bar" style="height:28px;">
              <div class="dots"><span></span><span></span><span></span></div>
              <div class="address-pill">Pi PDF 阅读器 · Variational Inference with Normalizing Flows</div>
              <div class="ext-pin"><img src="${piLogo}"><span>双语精读</span></div>
            </div>
            <img src="${shotPdfFormula}" style="width:736px; height:460px; object-fit:fill; display:block;">
          </div>
        </main>
      </body></html>`,
    },

    // 3. Screenshot 01: Pure Everyday Web Selection Translation (1280x800)
    {
      filename: '01-web-lightweight-selection.png',
      width: 1280,
      height: 800,
      html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>
        <main class="stage">
          <header class="slide-header">
            <div class="slide-title-group">
              <div class="pill-row"><span class="pill"><span class="pill-dot"></span>01 · 日常轻量阅读</span><span class="pill-en">Instant Selection &amp; Zero-Key Local Lookup</span></div>
              <h1 class="slide-title">网页选中即译，零 Key 端侧秒查与多出处生词本</h1>
            </div>
            <p class="slide-caption">未配 API 也可本机词表 0ms 秒查或启用浏览器已就绪语言包；<br>同一生词支持多文档例句溯源与 Anki 卡片导出，干净不打扰</p>
          </header>

          <div class="browser-frame" style="margin: 0 auto; width: 1002px; height: 654px;">
            <div class="browser-bar" style="height:28px;">
              <div class="dots"><span></span><span></span><span></span></div>
              <div class="address-pill">missing.csail.mit.edu/2026/version-control/</div>
              <div class="ext-pin"><img src="${piLogo}"><span>划词即译</span></div>
            </div>
            <div style="width:1002px; height:626px; background:#FFFFFF; overflow:hidden;">
              <img src="${shotWebSel}" style="width:1002px; height:626px; object-fit:fill; display:block;">
            </div>
          </div>
        </main>
      </body></html>`,
    },

    // 4. Screenshot 02: Inline Webpage Bilingual Immersion (1280x800)
    {
      filename: '02-web-bilingual-immersion.png',
      width: 1280,
      height: 800,
      html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>
        <main class="stage">
          <header class="slide-header">
            <div class="slide-title-group">
              <div class="pill-row"><span class="pill"><span class="pill-dot"></span>02 · 网页原位双语</span><span class="pill-en">Inline Bilingual · Code, Math &amp; Dynamic SPA Ready</span></div>
              <h1 class="slide-title">长文双语对照，完整保留代码块、公式与动态排版</h1>
            </div>
            <p class="slide-caption">译文紧随原段渐进展开，支持虚拟列表/SPA 重绘恢复与悬停显形盲读；<br>支持单段快捷键展开/收起、随时暂停继续或一键还原原页面</p>
          </header>

          <div class="browser-frame" style="margin: 0 auto; width: 1002px; height: 654px;">
            <div class="browser-bar" style="height:28px;">
              <div class="dots"><span></span><span></span><span></span></div>
              <div class="address-pill">missing.csail.mit.edu · 双语正文对照模式</div>
              <div class="ext-pin"><img src="${piLogo}"><span>双语阅读中</span></div>
            </div>
            <div style="width:1002px; height:626px; background:#FFFFFF; overflow:hidden;">
              <img src="${shotWebBi}" style="width:1002px; height:626px; object-fit:fill; display:block;">
            </div>
          </div>
        </main>
      </body></html>`,
    },

    // 5. Screenshot 03: PDF Bilingual Reader & Formula Region Selection (1280x800)
    {
      filename: '03-pdf-bilingual-reader.png',
      width: 1280,
      height: 800,
      html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>
        <main class="stage">
          <header class="slide-header">
            <div class="slide-title-group">
              <div class="pill-row"><span class="pill"><span class="pill-dot"></span>03 · PDF 论文精读</span><span class="pill-en">Two-Column PDF · Cross-Ref Peek · LaTeX / MathML Copy</span></div>
              <h1 class="slide-title">双栏论文原文旁对照，交叉引用微预览与公式框选</h1>
            </div>
            <p class="slide-caption">悬停或按 Alt+Enter 微预览交叉引用，支持 arXiv/HF/ACL/PMC 一键直开；<br>渲染公式一键复制 LaTeX 或 Word 原生 MathML，完整 PDF 永不上传</p>
          </header>

          <div class="browser-frame" style="margin: 0 auto; width: 1002px; height: 654px;">
            <div class="browser-bar" style="height:28px;">
              <div class="dots"><span></span><span></span><span></span></div>
              <div class="address-pill">Pi PDF 阅读器 · rezende15.pdf（本机打开 · 完整文件永不上传）</div>
              <div class="ext-pin"><img src="${piLogo}"><span>PDF 精读</span></div>
            </div>
            <div style="width:1002px; height:626px; background:#FFFFFF; overflow:hidden;">
              <img src="${shotPdfFormula}" style="width:1002px; height:626px; object-fit:fill; display:block;">
            </div>
          </div>
        </main>
      </body></html>`,
    },

    // 6. Screenshot 04: Overleaf LaTeX Source Protection (1280x800)
    {
      filename: '04-overleaf-latex-protection.png',
      width: 1280,
      height: 800,
      html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>
        <main class="stage">
          <header class="slide-header">
            <div class="slide-title-group">
              <div class="pill-row"><span class="pill"><span class="pill-dot"></span>04 · Overleaf 科研写作</span><span class="pill-en">Overleaf Translation &amp; LaTeX-Safe Academic Polish</span></div>
              <h1 class="slide-title">Overleaf 中英学术互译，一键润色自动锁定 LaTeX</h1>
            </div>
            <p class="slide-caption">中文草稿直译学术英文并支持一键英文学术润色，严格锁定 \\cite{}、公式与宏命令；<br>支持可确认术语的双向复用，写作与审稿改稿无需跳出编辑器</p>
          </header>

          <div class="browser-frame" style="margin: 0 auto; width: 1002px; height: 654px;">
            <div class="browser-bar" style="height:28px;">
              <div class="dots"><span></span><span></span><span></span></div>
              <div class="address-pill">www.overleaf.com · Snowmass Tau Neutrino Whitepaper</div>
              <div class="ext-pin"><img src="${piLogo}"><span>LaTeX 保护已启用</span></div>
            </div>
            <div style="width:1002px; height:626px; background:#FFFFFF; overflow:hidden;">
              <img src="${shotOverleaf}" style="width:1002px; height:626px; object-fit:fill; display:block;">
            </div>
          </div>
        </main>
      </body></html>`,
    },

    // 7. Screenshot 05: 1-Step Multimodal Setup + On-demand Terminology (1280x800)
    {
      filename: '05-setup-and-terminology.png',
      width: 1280,
      height: 800,
      html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
        .split-stage {
          position: relative;
          z-index: 2;
          margin: 0 auto;
          width: 1176px;
          height: 652px;
          display: grid;
          grid-template-columns: 1.04fr 0.96fr;
          gap: 24px;
          align-items: stretch;
        }
        .feature-panel {
          background: rgba(255, 255, 255, 0.82);
          border: 1px solid rgba(19, 28, 46, 0.10);
          border-radius: 18px;
          padding: 18px 20px;
          box-shadow: 0 20px 50px rgba(16, 26, 50, 0.09);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          overflow: hidden;
        }
        .panel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }
        .panel-label {
          font-size: 15px;
          font-weight: 800;
          color: #141E32;
        }
        .panel-sub {
          font-size: 12px;
          color: #53627E;
          font-weight: 600;
        }
        .panel-shot-wrap {
          flex: 1;
          background: #FFFFFF;
          border-radius: 14px;
          border: 1px solid rgba(19, 28, 46, 0.09);
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 10px;
        }
      </style></head><body>
        <main class="stage">
          <header class="slide-header">
            <div class="slide-title-group">
              <div class="pill-row"><span class="pill"><span class="pill-dot"></span>05 · 轻界面 · 深能力</span><span class="pill-en">BYOK Local-First · Document Glossaries &amp; Private Notes</span></div>
              <h1 class="slide-title">自备 API 一步联配，领域术语与本机资料库按需开启</h1>
            </div>
            <p class="slide-caption">支持自备 API Key 直连云端或本机兼容接口，零中转服务器、无账号无广告；<br>深层科研工具收纳有序，术语、生词与批注全部本机可控</p>
          </header>

          <section class="split-stage">
            <div class="feature-panel">
              <div class="panel-head">
                <span class="panel-label">首次引导 · 识别视觉模型自动同步公式识别</span>
                <span class="panel-sub">零中转服务器 · Key 本机保存（可选仅会话）</span>
              </div>
              <div class="panel-shot-wrap">
                <img src="${rawOnboarding3}" style="max-width:100%; max-height:552px; object-fit:contain; display:block; clip-path:inset(3px round 14px);">
              </div>
            </div>

            <div class="feature-panel">
              <div class="panel-head">
                <span class="panel-label">科研进阶 · 本文术语核对与跨论文词条复用</span>
                <span class="panel-sub">保护既有人工修正 · 本地文档库检索</span>
              </div>
              <div class="panel-shot-wrap" style="padding:0;">
                <div style="width:516px; height:572px; overflow:hidden; position:relative; border-radius:12px;">
                  <img src="${shotTerms}" style="width:1052px; height:658px; object-fit:cover; margin-left:-268px; margin-top:-14px; display:block;">
                </div>
              </div>
            </div>
          </section>
        </main>
      </body></html>`,
    },
  ];

  console.log('2. Rendering 7 Chrome Web Store visual assets...');
  const browser = await chromium.launch({ headless: true });
  try {
    for (const spec of specs) {
      const page = await browser.newPage({
        viewport: { width: spec.width, height: spec.height },
        deviceScaleFactor: 1,
      });
      await page.setContent(spec.html, { waitUntil: 'load' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.images].map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise((resolve, reject) => {
                  img.addEventListener('load', resolve, { once: true });
                  img.addEventListener('error', reject, { once: true });
                }),
          ),
        );
      });
      await page.screenshot({
        path: path.join(OUT_DIR, spec.filename),
        type: 'png',
      });
      await page.close();
      console.log(`   Rendered ${spec.filename} (${spec.width}x${spec.height})`);
    }
  } finally {
    await browser.close();
  }

  console.log('3. Converting PNGs to 24-bit RGB (no alpha) per Chrome Web Store requirement...');
  await convertPngsTo24BitRgb(
    OUT_DIR,
    specs.map((s) => s.filename),
  );

  // Write a local HTML gallery index for convenient browsing
  const galleryHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>Pi Translator v0.23.0 商店视觉素材预览</title>
  <style>
    body { max-width: 1320px; margin: 40px auto; padding: 0 24px; color: #141D2E; background: #F4F6FA; font-family: "Microsoft YaHei UI", "Segoe UI", sans-serif; }
    h1 { font-size: 28px; margin-bottom: 8px; }
    p.lead { color: #50607A; margin-bottom: 32px; }
    .promos { display: grid; grid-template-columns: 440px 1fr; gap: 24px; align-items: start; margin-bottom: 48px; }
    section { margin: 36px 0; }
    h2 { font-size: 17px; margin-bottom: 12px; color: #243352; }
    img { display: block; max-width: 100%; height: auto; border-radius: 12px; border: 1px solid rgba(19,28,46,0.12); box-shadow: 0 10px 28px rgba(16,26,50,0.08); background: #fff; }
  </style>
</head>
<body>
  <h1>Pi Translator v0.23.0 · 双端商店视觉素材</h1>
  <p class="lead">定位：日常网页轻量即译 + 科研论文/Overleaf 原文旁精读（轻界面 · 深能力） · 全部为 24-bit RGB 无透明通道标准尺寸 PNG</p>
  <div class="promos">
    <div>
      <h2>小型宣传图 · 440×280</h2>
      <img src="small-promo-440x280.png" alt="Small Promo 440x280">
    </div>
    <div>
      <h2>大型横幅宣传图 · 1400×560</h2>
      <img src="large-promo-1400x560.png" alt="Large Promo 1400x560">
    </div>
  </div>
  ${specs
    .slice(2)
    .map(
      (s) => `<section><h2>${s.filename} · ${s.width}×${s.height}</h2><img src="${s.filename}" alt="${s.filename}"></section>`,
    )
    .join('\n')}
</body>
</html>`;
  await writeFile(path.join(OUT_DIR, 'index.html'), galleryHtml, 'utf8');
  await rm(RAW_DIR, { recursive: true, force: true }).catch(() => {});
  console.log(`Done! Assets written to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
