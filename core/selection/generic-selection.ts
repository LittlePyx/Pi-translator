import type {
  PassiveSelectionEnvironment,
  SelectionSnapshot,
  SelectionSource,
  ViewportRect,
} from './types';
import type { ContextMode } from '../settings/schema';
import { LEXICAL_LOOKUP_MAX_CHARACTERS } from '../translation/lexical-lookup';
import { captureSelectionContext, isSensitiveTextControl } from './selection-context';
import { replaceRenderedMathWithLatex } from './rendered-math';

function createRequestId(): string {
  return crypto.randomUUID();
}

function hashText(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function toViewportRect(rect: DOMRect): ViewportRect | undefined {
  if (![rect.top, rect.left, rect.right, rect.bottom].every(Number.isFinite)) {
    return undefined;
  }
  return {
    top: rect.top,
    left: rect.left,
    right: rect.right,
    bottom: rect.bottom,
  };
}

const TERMINAL_SURFACE_SELECTOR = [
  '[role="terminal"]',
  '[data-terminal]',
  '.xterm',
  '.xterm-screen',
  '.terminal',
  '.terminal-view',
  '.terminal-output',
].join(',');

const CODE_SURFACE_SELECTOR = [
  'pre',
  'code',
  'samp',
  '[role="code"]',
  '[data-code-editor]',
  '.monaco-editor',
  '.view-lines',
  '.CodeMirror',
  '.cm-editor',
  '.cm-content',
  '.ace_editor',
  '.ace_content',
  '.blob-code',
  '.code-line',
].join(',');

function nodeElement(node: Node | null): Element | undefined {
  return node instanceof Element ? node : node?.parentElement ?? undefined;
}

function closestAcrossShadowRoots(element: Element | undefined, selector: string): Element | undefined {
  let current = element;
  while (current) {
    const match = current.closest(selector);
    if (match) return match;
    const root = current.getRootNode();
    current = root instanceof ShadowRoot ? root.host : undefined;
  }
  return undefined;
}

function passiveSelectionEnvironmentForElement(
  element: Element | undefined,
): PassiveSelectionEnvironment | undefined {
  if (closestAcrossShadowRoots(element, TERMINAL_SURFACE_SELECTOR)) return 'terminal';
  if (closestAcrossShadowRoots(element, CODE_SURFACE_SELECTOR)) return 'code';
  return undefined;
}

function passiveSelectionEnvironmentForRange(range: Range): PassiveSelectionEnvironment | undefined {
  const start = passiveSelectionEnvironmentForElement(nodeElement(range.startContainer));
  const end = passiveSelectionEnvironmentForElement(nodeElement(range.endContainer));
  if (start && start === end) return start;
  const common = passiveSelectionEnvironmentForElement(nodeElement(range.commonAncestorContainer));
  return common && (!start || start === common) && (!end || end === common) ? common : undefined;
}

function selectionTextWithMathSource(range: Range, fallback: string): string {
  const fragment = range.cloneContents();
  // Selecting a whole source in a list, grid or flex row can include the
  // nested translation and action labels. A selection *inside* a translation
  // is still a valid selection in its own right.
  const outputs = fragment.querySelectorAll('[data-pi-bilingual-translation],[data-pi-bilingual-error],[data-pi-bilingual-pending]');
  if (outputs.length) {
    // In translation-only mode a whole cell includes the concealed source
    // (font-size: 0) even though the user only sees the translated run.
    const translated = document.documentElement.hasAttribute('data-pi-bilingual-translation-only');
    if (translated) {
      if (nodeElement(range.commonAncestorContainer)?.closest('[data-pi-bilingual-source-hidden="inline"]')) {
        fragment.replaceChildren(...outputs);
      }
      for (const source of fragment.querySelectorAll('[data-pi-bilingual-source-hidden]')) {
        source.replaceWith(...source.querySelectorAll('[data-pi-bilingual-translation]'));
      }
    }
    for (const node of outputs) {
      const text = translated && !node.matches('[data-pi-bilingual-hidden],[data-pi-bilingual-obscured],[data-pi-bilingual-inactive]')
        ? node.querySelector('[data-pi-bilingual-text]') : null;
      node.replaceWith(text ?? ' ', ' ');
    }
    fragment.querySelectorAll('script,style,noscript,template,button,textarea,select,[hidden],[aria-hidden="true"],[data-private="true"],[data-sensitive="true"]')
      .forEach(node => node.remove());
  }
  const replacements = replaceRenderedMathWithLatex(fragment);
  if (outputs.length) return fragment.textContent?.trim() ?? '';
  return replacements ? fragment.textContent?.trim() || fallback : fallback;
}

function createSnapshot(
  sourceText: string,
  source: SelectionSource,
  rect?: ViewportRect,
  metadata?: Pick<
    SelectionSnapshot,
    'contextText' | 'contextOffset' | 'sensitiveField' | 'passiveSelectionEnvironment'
  >,
): SelectionSnapshot | undefined {
  const normalizedText = sourceText.trim();
  if (!normalizedText) {
    return undefined;
  }
  return {
    requestId: createRequestId(),
    sourceText,
    normalizedText,
    source,
    pageUrl: location.href,
    capturedAt: Date.now(),
    selectionHash: hashText(normalizedText),
    ...(metadata?.contextText ? { contextText: metadata.contextText } : {}),
    ...(metadata?.contextOffset !== undefined ? { contextOffset: metadata.contextOffset } : {}),
    ...(metadata?.sensitiveField ? { sensitiveField: true } : {}),
    ...(metadata?.passiveSelectionEnvironment
      ? { passiveSelectionEnvironment: metadata.passiveSelectionEnvironment }
      : {}),
    ...(rect ? { rect } : {}),
  };
}

function captureTextControl(active: Element | null = document.activeElement): SelectionSnapshot | undefined {
  if (!active?.isConnected) return undefined;
  const isTextArea = active instanceof HTMLTextAreaElement;
  const isTextInput =
    active instanceof HTMLInputElement &&
    ['text', 'search', 'url', 'email', 'tel'].includes(active.type);
  if (!isTextArea && !isTextInput) {
    return undefined;
  }

  const start = active.selectionStart;
  const end = active.selectionEnd;
  if (start === null || end === null || start === end) {
    return undefined;
  }
  const passiveSelectionEnvironment = passiveSelectionEnvironmentForElement(active);
  return createSnapshot(
    active.value.slice(start, end),
    'text-control',
    toViewportRect(active.getBoundingClientRect()),
    {
      sensitiveField: isSensitiveTextControl(active),
      ...(passiveSelectionEnvironment ? { passiveSelectionEnvironment } : {}),
    },
  );
}

// Identify a selection by its range, not its viewport coordinates or the
// surrounding page text. Scrolling and live text updates are not new gestures.
const contextNodes = new WeakMap<Node, number>();
let nextContextNode = 0;

function captureWindowSelection(contextMode: ContextMode): SelectionSnapshot | undefined {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return undefined;
  }

  const range = selection.getRangeAt(0);
  let rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    const rects = range.getClientRects();
    rect = rects.item(rects.length - 1) ?? rect;
  }
  const anchorElement =
    selection.anchorNode instanceof Element
      ? selection.anchorNode
      : selection.anchorNode?.parentElement;
  const source: SelectionSource = anchorElement?.closest('[contenteditable="true"]')
    ? 'contenteditable'
    : 'window-selection';

  const selectedText = selectionTextWithMathSource(range, selection.toString());
  const context = captureSelectionContext(anchorElement, selectedText, contextMode, range);
  const passiveSelectionEnvironment = passiveSelectionEnvironmentForRange(range);
  const snapshot = createSnapshot(selectedText, source, toViewportRect(rect), {
    ...context,
    ...(passiveSelectionEnvironment ? { passiveSelectionEnvironment } : {}),
    sensitiveField: Boolean(
      anchorElement?.closest('[data-private="true"],[data-sensitive="true"],input[type="password"]'),
    ),
  });
  if (snapshot && context && !snapshot.sensitiveField &&
      snapshot.normalizedText.length <= LEXICAL_LOOKUP_MAX_CHARACTERS) {
    const node = range.startContainer;
    const id = contextNodes.get(node) ?? ++nextContextNode;
    contextNodes.set(node, id);
    snapshot.selectionHash += ':' + id + ':' + range.startOffset;
  }
  return snapshot;
}

export function captureSelectionSnapshot(
  contextMode: ContextMode = 'off',
  keyboardTextControl?: HTMLInputElement | HTMLTextAreaElement,
): SelectionSnapshot | undefined {
  return captureTextControl(keyboardTextControl ?? document.activeElement) ?? captureWindowSelection(contextMode);
}

export function createContextMenuSnapshot(
  text: string,
  pageUrl: string,
): SelectionSnapshot {
  const normalizedText = text.trim();
  return {
    requestId: createRequestId(),
    sourceText: text,
    normalizedText,
    source: 'context-menu',
    pageUrl,
    capturedAt: Date.now(),
    selectionHash: hashText(normalizedText),
  };
}
