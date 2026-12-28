import { msg, t } from '../../core/i18n/ui-language';

export interface LocalModelDetectionResult {
  engine: 'ollama' | 'lmstudio';
  apiBaseUrl: string;
  presetId: string;
  suggestedApiKey: string;
  models: string[];
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 2400,
): Promise<{ data?: unknown; forbidden?: boolean }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (response.status === 403) return { forbidden: true };
    if (!response.ok) return {};
    return { data: await response.json() };
  } catch {
    return {};
  } finally {
    window.clearTimeout(timer);
  }
}

export interface LocalModelProbeOutcome {
  found?: LocalModelDetectionResult;
  ollamaForbidden?: boolean;
}

/**
 * Probes local Ollama (`11434`) and LM Studio (`1234`) endpoints strictly on
 * explicit user action. Never runs silently on page load.
 */
export async function probeLocalModelServersDetailed(): Promise<LocalModelProbeOutcome> {
  const ollamaProbe = await fetchJsonWithTimeout('http://127.0.0.1:11434/api/tags');
  const ollamaRaw = ollamaProbe.data as
    | { models?: Array<{ name?: string }> }
    | undefined;
  const ollamaModels = (ollamaRaw?.models ?? [])
    .map((m) => m.name?.trim())
    .filter((name): name is string => Boolean(name));
  if (ollamaModels.length > 0) {
    return {
      found: {
        engine: 'ollama',
        apiBaseUrl: 'http://127.0.0.1:11434/v1',
        presetId: 'ollama',
        suggestedApiKey: 'ollama',
        models: ollamaModels,
      },
    };
  }

  const lmProbe = await fetchJsonWithTimeout('http://127.0.0.1:1234/v1/models');
  const lmRaw = lmProbe.data as
    | { data?: Array<{ id?: string }> }
    | undefined;
  const lmModels = (lmRaw?.data ?? [])
    .map((m) => m.id?.trim())
    .filter((id): id is string => Boolean(id));
  if (lmModels.length > 0) {
    return {
      found: {
        engine: 'lmstudio',
        apiBaseUrl: 'http://127.0.0.1:1234/v1',
        presetId: 'custom',
        suggestedApiKey: 'lm-studio',
        models: lmModels,
      },
    };
  }
  return ollamaProbe.forbidden ? { ollamaForbidden: true } : {};
}

export async function probeLocalModelServers(): Promise<LocalModelDetectionResult | undefined> {
  return (await probeLocalModelServersDetailed()).found;
}

export function bindLocalModelDetector(bindings: {
  button: HTMLButtonElement | null;
  status: HTMLElement | null;
  apiPreset: HTMLSelectElement;
  apiBaseUrl: HTMLInputElement;
  apiKeyInput: HTMLInputElement;
  modelInput: HTMLInputElement;
  modelList: HTMLDataListElement;
  onDetected?: () => void;
}): void {
  const {
    button,
    status,
    apiPreset,
    apiBaseUrl,
    apiKeyInput,
    modelInput,
    modelList,
    onDetected,
  } = bindings;
  if (!button) return;

  button.addEventListener('click', () => {
    button.disabled = true;
    if (status) {
      status.hidden = false;
      status.textContent = t('正在探测本机 Ollama / LM Studio 服务…');
    }
    void probeLocalModelServersDetailed()
      .then(({ found, ollamaForbidden }) => {
        if (!found) {
          if (status) {
            status.hidden = false;
            status.textContent = ollamaForbidden
              ? t('已检测到 Ollama（11434），但被跨域策略拦截：请设置环境变量 OLLAMA_ORIGINS="*" 后重启 Ollama。')
              : t('未检测到本机服务（11434 / 1234）：请先启动 Ollama 或 LM Studio；若 Ollama 已启动，请确认已配置 OLLAMA_ORIGINS="*"。');
          }
          return;
        }
        if ([...apiPreset.options].some((opt) => opt.value === found.presetId)) {
          apiPreset.value = found.presetId;
          apiPreset.dispatchEvent(new Event('change', { bubbles: true }));
        }
        apiBaseUrl.value = found.apiBaseUrl;
        apiBaseUrl.dispatchEvent(new Event('input', { bubbles: true }));
        if (!apiKeyInput.value.trim()) {
          apiKeyInput.value = found.suggestedApiKey;
          apiKeyInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        modelList.replaceChildren();
        for (const id of found.models) {
          const opt = document.createElement('option');
          opt.value = id;
          modelList.append(opt);
        }
        modelInput.value = found.models[0]!;
        modelInput.dispatchEvent(new Event('input', { bubbles: true }));
        onDetected?.();
        if (status) {
          status.hidden = false;
          const label = found.engine === 'ollama' ? 'Ollama' : 'LM Studio';
          status.textContent = msg`已检测到本机 ${label} · ${found.models.length} 个模型，已自动填入 ${found.models[0]!}（点击「测试并保存」启用）。`;
        }
      })
      .finally(() => {
        button.disabled = false;
      });
  });
}
