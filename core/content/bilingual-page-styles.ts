export interface BilingualTranslationStyleTokens {
  TRANSLATION_ATTRIBUTE: string;
  TRANSLATION_TEXT_ATTRIBUTE: string;
  TRANSLATION_ACTIONS_ATTRIBUTE: string;
  TRANSLATION_FEEDBACK_ATTRIBUTE: string;
  TRANSLATION_FORMULA_NOTICE_ATTRIBUTE: string;
  TRANSLATION_HIDDEN_ATTRIBUTE: string;
  TRANSLATION_GLOBAL_HIDDEN_ATTRIBUTE: string;
  SOURCE_HIDDEN_ATTRIBUTE: string;
  TRANSLATION_BUSY_ATTRIBUTE: string;
  TRANSLATION_HINT_ATTRIBUTE: string;
  TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE: string;
  TRANSLATION_PENDING_ATTRIBUTE: string;
  ERROR_ATTRIBUTE: string;
  BLOCK_SELECTOR: string;
}

export function buildBilingualTranslationStyle(tokens: BilingualTranslationStyleTokens): string {
  const {
    TRANSLATION_ATTRIBUTE,
    TRANSLATION_TEXT_ATTRIBUTE,
    TRANSLATION_ACTIONS_ATTRIBUTE,
    TRANSLATION_FEEDBACK_ATTRIBUTE,
    TRANSLATION_FORMULA_NOTICE_ATTRIBUTE,
    TRANSLATION_HIDDEN_ATTRIBUTE,
    TRANSLATION_GLOBAL_HIDDEN_ATTRIBUTE,
    SOURCE_HIDDEN_ATTRIBUTE,
    TRANSLATION_BUSY_ATTRIBUTE,
    TRANSLATION_HINT_ATTRIBUTE,
    TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE,
    TRANSLATION_PENDING_ATTRIBUTE,
    ERROR_ATTRIBUTE,
    BLOCK_SELECTOR,
  } = tokens;
  return `
    [${TRANSLATION_ATTRIBUTE}] {
      all: initial !important;
      display: block !important;
      position: relative !important;
      box-sizing: border-box !important;
      width: auto !important;
      margin: .36em 0 .92em !important;
      border-left: 1.5px solid color-mix(in srgb, var(--pi-bilingual-color) 22%, transparent) !important;
      border-radius: 0 !important;
      padding: .16em .55em .2em .78em !important;
      color: var(--pi-bilingual-color) !important;
      background: transparent !important;
      font-family: var(--pi-bilingual-font) !important;
      font-size: var(--pi-bilingual-size) !important;
      font-style: normal !important;
      font-weight: 400 !important;
      line-height: 1.65 !important;
      letter-spacing: normal !important;
      opacity: .9 !important;
      text-align: left !important;
      text-decoration: none !important;
      text-transform: none !important;
      white-space: pre-wrap !important;
      overflow-wrap: anywhere !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_GLOBAL_HIDDEN_ATTRIBUTE}] {
      display: none !important;
    }
    [${TRANSLATION_ATTRIBUTE}][data-pi-bilingual-obscured] {
      clip-path: inset(50%) !important;
      pointer-events: none !important;
    }
    html[data-pi-bilingual-style="quote"] [${TRANSLATION_ATTRIBUTE}] {
      border: 1px solid color-mix(in srgb, var(--pi-bilingual-color) 11%, transparent) !important;
      border-left: 2.5px solid color-mix(in srgb, var(--pi-bilingual-color) 36%, transparent) !important;
      border-radius: 0 8px 8px 0 !important;
      padding: .36em .78em .4em .88em !important;
      background: color-mix(in srgb, var(--pi-bilingual-color) 4.8%, transparent) !important;
    }
    html[data-pi-bilingual-style="accent"] [${TRANSLATION_ATTRIBUTE}] {
      border-left: 3px solid var(--pi-primary, #2563eb) !important;
      border-radius: 0 !important;
      padding: .16em .55em .2em .86em !important;
      background: transparent !important;
      opacity: .96 !important;
    }
    html[data-pi-bilingual-style="underline"] [${TRANSLATION_ATTRIBUTE}] {
      border-left: 0 !important;
      border-bottom: 1.5px dashed color-mix(in srgb, var(--pi-bilingual-color) 28%, transparent) !important;
      border-radius: 0 !important;
      padding: .12em .1em .34em 0 !important;
      background: transparent !important;
      opacity: .92 !important;
    }
    html[data-pi-bilingual-style="blur"] [${TRANSLATION_ATTRIBUTE}] [${TRANSLATION_TEXT_ATTRIBUTE}] {
      transition: filter .16s ease, opacity .16s ease !important;
    }
    html[data-pi-bilingual-style="blur"]:not([data-pi-bilingual-translation-only]) [${TRANSLATION_ATTRIBUTE}]:not(:hover):not(:focus-within):not([data-pi-bilingual-revealed]) [${TRANSLATION_TEXT_ATTRIBUTE}] {
      filter: blur(5.5px) !important;
      opacity: .68 !important;
      user-select: none !important;
      cursor: pointer !important;
    }
    [${SOURCE_HIDDEN_ATTRIBUTE}="block"] {
      display: none !important;
    }
    [${SOURCE_HIDDEN_ATTRIBUTE}="inline"] {
      color: transparent !important;
      font-size: 0 !important;
      line-height: 0 !important;
    }
    [${SOURCE_HIDDEN_ATTRIBUTE}="inline"] > :not([${TRANSLATION_ATTRIBUTE}]) {
      display: none !important;
    }
    [${TRANSLATION_PENDING_ATTRIBUTE}] {
      all: initial !important;
      display: block !important;
      box-sizing: border-box !important;
      width: auto !important;
      margin: .26em 0 .68em !important;
      border-left: 2px solid color-mix(in srgb, var(--pi-bilingual-color) 42%, transparent) !important;
      padding: .04em 0 .04em .72em !important;
      color: var(--pi-bilingual-color) !important;
      background: transparent !important;
      font-family: var(--pi-bilingual-font) !important;
      font-size: var(--pi-bilingual-size) !important;
      font-style: normal !important;
      font-weight: 400 !important;
      line-height: 1.45 !important;
      letter-spacing: normal !important;
      opacity: .56 !important;
      text-align: left !important;
      text-decoration: none !important;
      text-transform: none !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_PENDING_ATTRIBUTE}] > button {
      all: initial !important;
      display: inline-block !important;
      margin-left: .65em !important;
      padding: 4px !important;
      min-height: 28px !important;
      color: inherit !important;
      font: inherit !important;
      text-decoration: underline !important;
      cursor: pointer !important;
    }
    [${TRANSLATION_PENDING_ATTRIBUTE}] > button:focus-visible { outline: 2px solid currentColor !important; outline-offset: 2px !important; }
    [${TRANSLATION_TEXT_ATTRIBUTE}] {
      all: initial !important;
      display: block !important;
      color: inherit !important;
      font: inherit !important;
      line-height: inherit !important;
      letter-spacing: inherit !important;
      white-space: pre-wrap !important;
      overflow-wrap: anywhere !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-rich-strong {
      font-weight: 700 !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math-inline {
      display: inline-flex !important;
      max-width: 100% !important;
      vertical-align: -.14em !important;
      white-space: normal !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math-display {
      display: block !important;
      width: 100% !important;
      margin: .62em 0 !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      text-align: center !important;
      line-height: 1.28 !important;
      white-space: normal !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math-display.pi-math-numbered {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) max-content !important;
      align-items: center !important;
      column-gap: 6px !important;
      overflow: visible !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math-scroll {
      min-width: 0 !important;
      max-width: 100% !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      text-align: center !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-equation-tag {
      align-self: center !important;
      font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", serif !important;
      font-size: .9em !important;
      font-variant-numeric: tabular-nums !important;
      line-height: 1 !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math math {
      color: inherit !important;
      font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", serif !important;
      font-synthesis: none !important;
    }
    [${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}] {
      all: initial !important;
      display: flex !important;
      width: fit-content !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
      margin-top: .36em !important;
      align-items: center !important;
      gap: .38em !important;
      color: color-mix(in srgb, var(--pi-bilingual-color) 66%, #64748b 34%) !important;
      font-family: var(--pi-bilingual-font) !important;
      font-size: max(11px, calc(var(--pi-bilingual-size) * .72)) !important;
      font-style: normal !important;
      font-weight: 400 !important;
      line-height: 1.35 !important;
    }
    [${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}] button {
      all: initial !important;
      min-height: 24px !important;
      box-sizing: border-box !important;
      border: 1px solid color-mix(in srgb, var(--pi-bilingual-color) 28%, transparent) !important;
      border-radius: 999px !important;
      padding: 2px 8px !important;
      color: var(--pi-bilingual-color) !important;
      background: color-mix(in srgb, var(--pi-bilingual-color) 8%, transparent) !important;
      cursor: pointer !important;
      font: 600 11px/1.2 var(--pi-bilingual-font) !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}] button:hover {
      background: color-mix(in srgb, var(--pi-bilingual-color) 15%, transparent) !important;
    }
    [${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}] button:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--pi-bilingual-color) 45%, transparent) !important;
      outline-offset: 2px !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
      all: initial !important;
      display: flex !important;
      position: absolute !important;
      top: .08em !important;
      left: -32px !important;
      z-index: 2 !important;
      box-sizing: border-box !important;
      width: 26px !important;
      height: 26px !important;
      margin: 0 !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 3px !important;
      border: 0 !important;
      border-radius: 999px !important;
      padding: 0 !important;
      overflow: visible !important;
      opacity: 0 !important;
      pointer-events: none !important;
      transition: opacity 120ms ease, transform 120ms ease !important;
      color: color-mix(in srgb, var(--pi-bilingual-color) 78%, transparent) !important;
      background: transparent !important;
      box-shadow: none !important;
      font: 500 11px/1.2 var(--pi-bilingual-font) !important;
    }
    [${TRANSLATION_ATTRIBUTE}]:hover > [${TRANSLATION_ACTIONS_ATTRIBUTE}],
    [${TRANSLATION_ATTRIBUTE}]:focus-within > [${TRANSLATION_ACTIONS_ATTRIBUTE}],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_BUSY_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HINT_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
      opacity: .78 !important;
      pointer-events: auto !important;
    }
    [${TRANSLATION_FEEDBACK_ATTRIBUTE}] {
      all: initial !important;
      display: block !important;
      width: fit-content !important;
      max-width: 100% !important;
      min-height: 0 !important;
      margin-top: .26em !important;
      color: color-mix(in srgb, var(--pi-bilingual-color) 62%, #64748b 38%) !important;
      font: 500 max(11.5px, calc(var(--pi-bilingual-size) * .72))/1.4 var(--pi-bilingual-font) !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_FEEDBACK_ATTRIBUTE}]:empty { display: none !important; }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button {
      all: initial !important;
      min-height: 26px !important;
      box-sizing: border-box !important;
      border: 0 !important;
      border-radius: 7px !important;
      padding: 4px 8px !important;
      color: inherit !important;
      background: transparent !important;
      font: 500 11.5px/1.2 var(--pi-bilingual-font) !important;
      cursor: pointer !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button:hover {
      color: var(--pi-bilingual-color) !important;
      background: color-mix(in srgb, currentColor 9%, transparent) !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button:focus-visible {
      outline: 2px solid color-mix(in srgb, currentColor 55%, transparent) !important;
      outline-offset: 1px !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button:disabled {
      opacity: .55 !important;
      cursor: default !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[hidden] { display: none !important; }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="copy"],
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="retranslate"],
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
      display: none !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="more"] {
      display: grid !important;
      width: 26px !important;
      height: 26px !important;
      min-height: 26px !important;
      padding: 0 0 4px !important;
      place-items: center !important;
      border: 1px solid color-mix(in srgb, currentColor 14%, transparent) !important;
      border-radius: 999px !important;
      background: color-mix(in srgb, var(--pi-bilingual-surface) 96%, transparent) !important;
      backdrop-filter: blur(8px) !important;
      box-shadow: 0 2px 8px color-mix(in srgb, var(--pi-bilingual-color) 8%, transparent) !important;
      font-size: 12px !important;
      letter-spacing: 1px !important;
    }
    /* A grid/flex item has no guaranteed outer gutter for the actions. */
    @media (any-hover: hover) {
      :is(${BLOCK_SELECTOR}) > [${TRANSLATION_ATTRIBUTE}]:not([${TRANSLATION_HIDDEN_ATTRIBUTE}]):not([${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]) {
        padding-right: 32px !important;
      }
      :is(${BLOCK_SELECTOR}) > [${TRANSLATION_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
        left: auto !important;
        right: 1px !important;
      }
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
      position: relative !important;
      inset: auto !important;
      flex-wrap: wrap !important;
      width: fit-content !important;
      height: auto !important;
      max-width: 100% !important;
      margin: .36em 0 0 auto !important;
      justify-content: flex-end !important;
      border: 1px solid color-mix(in srgb, var(--pi-bilingual-color) 12%, transparent) !important;
      border-radius: 9px !important;
      padding: 2px !important;
      opacity: .92 !important;
      pointer-events: auto !important;
      background: color-mix(in srgb, var(--pi-bilingual-surface) 97%, #6558d9 3%) !important;
      box-shadow: 0 5px 16px color-mix(in srgb, var(--pi-bilingual-color) 10%, transparent) !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="copy"],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="retranslate"],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
      display: inline-flex !important;
      align-items: center !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
      position: relative !important;
      inset: auto !important;
      width: fit-content !important;
      height: auto !important;
      margin-top: .28em !important;
      border: 0 !important;
      padding: 0 !important;
      background: transparent !important;
      box-shadow: none !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
      display: inline-flex !important;
      align-items: center !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="more"] {
      display: none !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}] > [${TRANSLATION_TEXT_ATTRIBUTE}] {
      display: none !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}] {
      margin-bottom: .5em !important;
      opacity: .72 !important;
    }
    @media (any-hover: none) {
      [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
        position: relative !important;
        inset: auto !important;
        width: fit-content !important;
        height: auto !important;
        margin-top: .28em !important;
        border: 0 !important;
        padding: 0 !important;
        opacity: .72 !important;
        pointer-events: auto !important;
        background: transparent !important;
        box-shadow: none !important;
      }
      [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="more"] {
        display: inline-flex !important;
        align-items: center !important;
      }
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="copy"],
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="retranslate"],
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
        display: inline-flex !important;
        align-items: center !important;
      }
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
        display: inline-flex !important;
        align-items: center !important;
      }
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="more"] {
        display: none !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      [${TRANSLATION_ACTIONS_ATTRIBUTE}] { transition: none !important; }
    }
    li > [${TRANSLATION_ATTRIBUTE}] { margin-bottom: .35em !important; }
    li > [${TRANSLATION_PENDING_ATTRIBUTE}] { margin-bottom: .35em !important; }
    [${ERROR_ATTRIBUTE}] {
      all: initial !important;
      display: flex !important;
      box-sizing: border-box !important;
      width: auto !important;
      margin: .28em 0 .72em !important;
      align-items: center !important;
      gap: .65em !important;
      border-left: 2px solid color-mix(in srgb, var(--pi-bilingual-color) 20%, #d97706 80%) !important;
      padding: .18em 0 .18em .72em !important;
      color: color-mix(in srgb, var(--pi-bilingual-color) 78%, #92400e 22%) !important;
      background: transparent !important;
      font-family: var(--pi-bilingual-font) !important;
      font-size: var(--pi-bilingual-size) !important;
      font-style: normal !important;
      font-weight: 400 !important;
      line-height: 1.45 !important;
    }
    [${ERROR_ATTRIBUTE}] > span {
      all: initial !important;
      min-width: 0 !important;
      flex: 1 1 auto !important;
      color: inherit !important;
      font: inherit !important;
      overflow-wrap: anywhere !important;
    }
    [${ERROR_ATTRIBUTE}] > button {
      all: initial !important;
      flex: 0 0 auto !important;
      min-height: 28px !important;
      box-sizing: border-box !important;
      border: 1px solid color-mix(in srgb, currentColor 20%, transparent) !important;
      border-radius: 6px !important;
      padding: 4px 8px !important;
      color: inherit !important;
      background: color-mix(in srgb, currentColor 7%, transparent) !important;
      font: 600 11px/1.2 var(--pi-bilingual-font) !important;
      cursor: pointer !important;
      white-space: nowrap !important;
    }
    [${ERROR_ATTRIBUTE}] > button:hover { background: color-mix(in srgb, currentColor 12%, transparent) !important; }
    [${ERROR_ATTRIBUTE}] > button:focus-visible { outline: 2px solid #6366f1 !important; outline-offset: 2px !important; }
    li > [${ERROR_ATTRIBUTE}] { margin-bottom: .35em !important; }
  `;
}

export function buildBilingualScopePreviewStyle(SCOPE_PREVIEW_ATTRIBUTE: string): string {
  return `
      [${SCOPE_PREVIEW_ATTRIBUTE}] {
        outline: 2px solid rgba(91, 82, 214, .48) !important;
        outline-offset: 3px !important;
        border-radius: 3px !important;
        cursor: pointer !important;
        transition: outline-color .14s ease, background-color .14s ease !important;
      }
      [${SCOPE_PREVIEW_ATTRIBUTE}="included"]:hover {
        outline-color: rgba(79, 70, 229, .86) !important;
        background-color: rgba(99, 102, 241, .055) !important;
      }
      [${SCOPE_PREVIEW_ATTRIBUTE}="excluded"] {
        outline-style: dashed !important;
        outline-color: rgba(120, 128, 145, .62) !important;
        background-color: rgba(148, 163, 184, .09) !important;
      }
  `;
}

export const BILINGUAL_LAUNCHER_STYLES = `
          :host { color-scheme: light dark; }
          .launcher { position:relative;display:flex;align-items:center;gap:0;box-sizing:border-box;border:1px solid rgba(148,163,184,.3);border-radius:11px;padding:3px 4px;color:#30394c;background:rgba(255,255,255,.97);box-shadow:0 3px 12px rgba(15,23,42,.08);font:11px/1.2 Inter,"Segoe UI","Microsoft YaHei",sans-serif;backdrop-filter:blur(10px); }
          button { min-height:32px;box-sizing:border-box;border:0;border-radius:7px;padding:5px 8px;color:#5b6170;background:transparent;cursor:pointer;font:620 11px/1.2 inherit;white-space:nowrap; }
          button:hover { color:#4f46d8;background:#f5f5fb; }
          button[data-action="start"] { display:inline-flex;align-items:center;padding:4px 10px 4px 7px;color:#30394c;background:transparent; }
          button[data-action="start"]:hover { color:#4f46d8;background:#f5f5fb; }
          .mark-shell { display:grid;width:22px;height:22px;margin-right:6px;place-items:center; }
          .mark { display:block;width:16px;height:14px;object-fit:contain; }
          .launcher-copy { display:flex;align-items:baseline; }
          .launcher-copy strong { font:750 11.5px/1.2 inherit; }
          .count { margin-left:4px;opacity:.82;font-size:10px;font-weight:550; }
          button[data-action="scope"] { position:relative;margin-left:2px;padding-left:10px;color:#727b8b; }
          button[data-action="scope"]::before { position:absolute;left:0;top:8px;width:1px;height:16px;background:#e4e7ec;content:""; }
          button[data-action="dismiss"] { min-width:28px;padding-inline:4px;color:#98a0ae;font-size:15px;font-weight:450; }
          details.more { position:relative;display:none; }
          details.more > summary { display:grid;place-items:center;width:30px;min-height:30px;box-sizing:border-box;border-radius:999px;color:#697386;cursor:pointer;font:700 14px/1 inherit;list-style:none; }
          details.more > summary::-webkit-details-marker { display:none; }
          details.more > summary:hover,details.more[open] > summary { background:#f0efff;color:#5a50d6; }
          .menu { position:absolute;right:0;bottom:calc(100% + 7px);display:grid;min-width:112px;box-sizing:border-box;border:1px solid rgba(99,102,241,.2);border-radius:10px;padding:5px;background:rgba(255,255,255,.98);box-shadow:0 10px 28px rgba(15,23,42,.18); }
          .menu button { width:100%;border-radius:7px;text-align:left; }
          @media (prefers-color-scheme: dark) { .launcher{color:#e5e9f0;border-color:#3c4553;background:rgba(24,31,43,.97);box-shadow:0 4px 14px rgba(0,0,0,.24)} .mark{filter:brightness(0) invert(1)} button,button[data-action="start"]{color:#d8dde6} button:hover,button[data-action="start"]:hover,details.more > summary:hover,details.more[open] > summary{color:#c7c3ff;background:#2a3140} button[data-action="scope"]{color:#aab2c0}button[data-action="scope"]::before{background:#3c4553}button[data-action="dismiss"],details.more > summary{color:#8f99aa}.menu{border-color:#3c4553;background:rgba(24,31,43,.98);box-shadow:0 10px 28px rgba(0,0,0,.32)} }
          @media (max-width:520px) { .launcher{padding:2px} button{min-height:32px}.count,.launcher>button[data-action="scope"],.launcher>button[data-action="dismiss"]{display:none}details.more{display:block} }
`;

export const BILINGUAL_CONTROL_BAR_STYLES = `
          :host { color-scheme: light dark; }
          .bar { position:relative;display:flex;width:min(520px,calc(100vw - 32px));flex-wrap:wrap;align-items:center;gap:6px;max-width:min(560px,calc(100vw - 32px));min-height:40px;box-sizing:border-box;overflow:visible;border:1px solid rgba(148,163,184,.3);border-radius:11px;padding:6px 70px 8px 9px;color:#253047;background:rgba(255,255,255,.97);box-shadow:0 4px 16px rgba(15,23,42,.09);font:12px/1.3 Inter,"Segoe UI","Microsoft YaHei",sans-serif;backdrop-filter:blur(10px);transition:max-width 140ms ease,border-radius 140ms ease;}
          .bar[data-collapsed="true"] { width:auto;flex-wrap:nowrap;max-width:min(390px,calc(100vw - 24px));border-radius:10px;padding:5px 36px 5px 9px;gap:6px; }
          .bar[data-collapsed="true"] .status-copy { display:block;flex:0 1 auto;max-width:min(235px,calc(100vw - 150px)); }
          .bar[data-collapsed="true"] .control-title,.bar[data-collapsed="true"] .progress,.bar[data-collapsed="true"] .language,.bar[data-collapsed="true"] button[data-action="pause"],.bar[data-collapsed="true"] details.more { display:none; }
          .mark { flex:0 0 auto;width:16px;height:14px;object-fit:contain; }
          .status-copy { display:grid;min-width:126px;flex:1 1 148px;gap:0; }
          .control-title { color:#343b4a;font-size:9.5px;font-weight:700;letter-spacing:.01em; }
          output { min-width:0;overflow:hidden;color:#71798a;font-size:10.25px;text-overflow:ellipsis;white-space:nowrap; }
          .progress { position:absolute;right:9px;bottom:0;left:9px;height:2px;overflow:hidden;border-radius:999px;background:#eceef3; }
          .progress i { display:block;width:var(--pi-bilingual-progress,0%);height:100%;border-radius:inherit;background:#5b57dc;transition:width .24s ease; }
          .bar[data-phase="complete"] .progress i { background:#229578; }
          .bar[data-phase="error"] .progress i { background:#cf5367; }
          .bar[data-phase="warning"] .progress i { background:#cf922d; }
          .language,.display { display:inline-flex;flex:0 0 auto;align-items:center;gap:3px;color:#657084;font-size:10.5px;white-space:nowrap; }
          .language>span,.display>span { position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%); }
          select { min-height:28px;box-sizing:border-box;border:0;border-radius:6px;padding:3px 20px 3px 4px;color:#4f46d8;background:transparent;cursor:pointer;font:600 11px/1.2 inherit; }
          select:hover { background:#f5f5fb; }
          select:disabled { opacity:.62;cursor:default; }
          button { min-width:30px;min-height:28px;border:0;border-radius:6px;padding:4px 7px;color:#5c6474;background:transparent;cursor:pointer;font:620 11px/1.2 inherit;white-space:nowrap; }
          button:hover { color:#4f46d8;background:#f5f5fb; }
          button:disabled { opacity:.62;cursor:default; }
          details.more { position:absolute;top:6px;right:37px;flex:0 0 auto; }
          details.more > summary { display:grid;place-items:center;min-width:30px;min-height:28px;box-sizing:border-box;border-radius:6px;color:#657084;cursor:pointer;font:700 14px/1 inherit;list-style:none; }
          details.more > summary::-webkit-details-marker { display:none; }
          details.more > summary:hover,details.more[open] > summary { color:#4f46d8;background:#f5f5fb; }
          .menu { position:absolute;right:0;bottom:calc(100% + 7px);display:grid;min-width:194px;max-height:min(420px,calc(100vh - 76px));overflow-y:auto;box-sizing:border-box;border:1px solid rgba(99,102,241,.22);border-radius:9px;padding:4px;background:rgba(255,255,255,.98);box-shadow:0 9px 28px rgba(15,23,42,.2); }
          .menu button { width:100%;justify-content:flex-start;color:#566176;background:transparent;text-align:left; }
          .menu button:hover { color:#4f46e5;background:#f0efff; }
          .menu-style { display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:28px;padding:2px 7px;color:#566176;font-size:11px; }
          .menu-style select { padding:2px 18px 2px 4px;font-size:11px; }
          .menu [role="separator"] { height:1px;margin:4px 5px;background:rgba(100,116,139,.2); }
          button[data-action="pause"] { order:10;min-width:48px;color:#4f46d8;background:#f1f1fb; }
          button[data-action="pause"]:hover { color:#4338ca;background:#e8e8f8; }
          button[data-action="compact"] { position:absolute;top:6px;right:6px;min-width:28px;padding-inline:5px;color:#7a8290;background:transparent;font-size:13px; }
          .bar[data-collapsed="true"] button[data-action="compact"] { top:5px;right:4px; }
          .language-confirmation { order:20;display:flex;flex:1 0 100%;align-items:center;gap:6px;border-top:1px solid rgba(99,102,241,.16);padding-top:6px;color:#566176; }
          .language-confirmation[hidden] { display:none; }
          .language-confirmation span { min-width:0;flex:1 1 auto;line-height:1.45; }
          .language-confirmation button[data-action="cancel-language"] { color:#657084;background:transparent; }
          .scope-panel { order:20;display:flex;flex:1 0 100%;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:5px 6px;border-top:1px solid rgba(99,102,241,.16);padding-top:6px;color:#566176; }
          .scope-panel[hidden] { display:none; }
          .scope-message { min-width:0;flex:1 0 100%;line-height:1.45; }
          .scope-presets,.scope-actions { display:flex;align-items:center;gap:3px; }
          .scope-presets { min-width:0;flex:1 1 auto; }
          .scope-actions { flex:0 0 auto; }
          .scope-presets button { min-width:0;padding-inline:6px;color:#657084;background:transparent; }
          .scope-presets button[aria-pressed="true"] { color:#4f46d8;background:#f0efff; }
          .scope-panel button[data-action="cancel-scope"] { color:#657084;background:transparent; }
          .start-confirmation { order:20;display:flex;flex:1 0 100%;align-items:center;justify-content:flex-end;gap:6px;border-top:1px solid rgba(99,102,241,.16);padding-top:6px;color:#566176; }
          .start-confirmation[hidden] { display:none; }
          .start-confirmation span { min-width:0;flex:1 1 auto;line-height:1.45; }
          .start-confirmation button[data-action="cancel-start"],.start-confirmation button[data-action="adjust-start"] { color:#657084;background:transparent; }
          .start-confirmation button[data-action="confirm-start"] { color:#fff;background:#5650db; }
          .start-confirmation button[data-action="confirm-start"]:hover { color:#fff;background:#4842c9; }
          @media (prefers-color-scheme: dark) { .bar{color:#edf1f7;border-color:#3c4553;background:rgba(24,31,43,.97);box-shadow:0 5px 18px rgba(0,0,0,.25)} .mark{filter:brightness(0) invert(1)} .control-title{color:#e5e9f0} output{color:#aab3c2}.progress{background:#343d4e}.language,.display{color:#aab3c2} select{color:#c7c3ff;background:transparent}select:hover{background:#2a3140}button{color:#b7bfcc;background:transparent}button:hover{color:#c7c3ff;background:#2a3140}button[data-action="pause"]{color:#c7c3ff;background:#30334f}button[data-action="pause"]:hover{color:#dedbff;background:#3a3d5d} details.more>summary,button[data-action="compact"],.language-confirmation button[data-action="cancel-language"],.scope-panel button[data-action="cancel-scope"],.scope-presets button,.start-confirmation button[data-action="cancel-start"],.start-confirmation button[data-action="adjust-start"]{color:#aab3c2;background:transparent}.scope-presets button[aria-pressed="true"]{color:#cbc7ff;background:#30334f}details.more>summary:hover,details.more[open]>summary,.menu button:hover{color:#cbc7ff;background:#2a3140}.menu{border-color:#3c4553;background:rgba(24,31,43,.98);box-shadow:0 10px 28px rgba(0,0,0,.32)}.menu button{color:#cbd2dd;background:transparent}.language-confirmation,.scope-panel,.start-confirmation{color:#cbd2dd;border-top-color:#3b4352} }
          @media (max-width:480px) { .bar{gap:5px;padding-left:8px} .mark{display:none} button{padding-inline:6px}.language>span,.display>span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.scope-presets{flex:1 0 100%;justify-content:flex-start}.scope-actions{margin-left:auto} }
`;
