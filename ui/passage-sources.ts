import { t, msg } from '../core/i18n/ui-language';
import type { PassageInput } from '../core/content/passage-explanation';
import type { ChatReference } from '../core/pdf/reading-conversations';

export interface PassageReturn {
  kind: 'passage';
  resume(): void;
  onCancel(cleanup: () => void): void;
}

interface Reference {
  label: string;
  start: number;
  end: number;
  render?: (signal: AbortSignal) => Promise<HTMLElement>;
}

export interface PassageChoice {
  id: string;
  name: string;
  adjacent: boolean;
  previewOnly?: boolean;
  text: string;
  references: Reference[];
}

export type PassageResolver = (selection: readonly string[]) => PassageInput;
export interface PassagePlan {
  key: string;
  choices: PassageChoice[];
  resolve: PassageResolver;
  refresh: () => Promise<PassageResolver>;
  references?(selection:readonly string[],input:PassageInput):ChatReference[][];
  locate: (id: string | undefined, reference: number, back: PassageReturn) => void;
}

function button(text: string, click: () => void) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = text;
  control.addEventListener('click', click);
  return control;
}

/** All page numbers, choices and canvases stay on this side of the preview
 * boundary. Only resolve(selected) can form an explanation input. */
export function passageSources(
  plan: PassagePlan, focus: string, summary: HTMLElement,
  onChange: () => void, locate: (id: string, reference: number) => void,
) {
  const { choices } = plan;
  const selected = new Set(choices.filter(c => c.adjacent).map(c => c.id));
  const container = document.createElement('div'), links = document.createElement('div');
  const panel = document.createElement('div'), actions = document.createElement('div');
  const scope = document.createElement('span'), picker = document.createElement('div');
  const termsLabel = document.createElement('label'), terms = document.createElement('input');
  const termName = document.createElement('span');
  terms.type = 'checkbox';
  terms.checked = true;
  terms.addEventListener('change', onChange);
  termsLabel.append(terms, termName);
  termsLabel.hidden = true;
  let termCount = 0;
  container.className = 'passage-references';
  links.className = 'passage-reference-links';
  panel.className = 'passage-comparison';
  actions.className = 'passage-comparison-actions';
  picker.className = 'passage-picker';
  picker.role = 'group';
  picker.ariaLabel = t('选择补充段落，最多两段');
  scope.className = 'passage-scope';
  summary.append(scope);
  let busy = false, paint: AbortController | undefined;
  type Preview = { choice: PassageChoice; ref: Reference; toggle: HTMLButtonElement };
  const previews: Preview[] = [];
  let open: Preview | undefined;
  const checks = new Map<PassageChoice, HTMLInputElement>();
  const selectedChoices = () => choices.filter(c => selected.has(c.id));
  const selection = () => selectedChoices().map(c => c.id);
  const showLabel = document.createElement('span');
  showLabel.textContent = t('文中引用');
  links.append(showLabel);
  for (const choice of choices) {
    for (const ref of choice.references) {
      const toggle = button(ref.label, () => {
        if (busy) return;
        if (open?.toggle === toggle) collapse();
        else {
          open = { choice, ref, toggle };
          redraw();
          showComparison();
        }
      });
      toggle.className = 'passage-reference';
      previews.push({ choice, ref, toggle });
    }
    if (choice.previewOnly) continue;
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.addEventListener('change', () => change(choice, check.checked));
    label.append(check, choice.name);
    picker.append(label);
    checks.set(choice, check);
  }
  // Display references in prose order without renumbering the selected
  // passages. Several reference buttons can lead to a single source.
  previews.sort((a,b) => a.ref.start - b.ref.start);
  links.append(...previews.map(preview => preview.toggle));
  container.append(links, panel, actions);
  container.hidden = !previews.length;
  picker.append(termsLabel);
  summary.after(picker);

  function change(choice: PassageChoice, add: boolean, replace?: PassageChoice) {
    if (busy || add && !replace && selected.size >= 2) return;
    if (replace) selected.delete(replace.id);
    if (add) selected.add(choice.id);
    else selected.delete(choice.id);
    redraw();
    onChange();
  }
  function describe() {
    picker.hidden = !checks.size && !termCount;
    terms.disabled = busy;
    termsLabel.hidden = !termCount;
    termName.textContent = msg`${termCount} 条术语`;
    const labels = [t('当前段落'), ...selectedChoices().map(c => c.name)];
    if (terms.checked && termCount) labels.push(termName.textContent);
    scope.textContent = labels.join(' · ');
  }
  function redraw() {
    describe();
    for (const [choice, check] of checks) {
      check.checked = selected.has(choice.id);
      check.disabled = busy || !check.checked && selected.size >= 2;
    }
    for (const { choice, toggle, ref } of previews) {
      const included = selected.has(choice.id);
      toggle.dataset.included = String(included);
      toggle.ariaLabel = included ? msg`${ref.label}，已选入解释` : ref.label;
      toggle.setAttribute('aria-expanded', String(toggle === open?.toggle));
      toggle.disabled = busy;
    }
    panel.hidden = actions.hidden = !open;
    if (!open) { actions.replaceChildren(); return; }
    const { choice, ref, toggle } = open;
    const jump = button(t('查看原页'), () => locate(choice.id, choice.references.indexOf(ref)));
    jump.className = 'passage-show-source';
    jump.ariaLabel = t('查看原页');
    actions.replaceChildren(jump);
    function edit(text: string, add: boolean, replace?: PassageChoice) {
      const update = button(text, () => {
        change(choice, add, replace);
        toggle.focus({ preventScroll: true });
      });
      actions.append(update);
    }
    if (choice.previewOnly) {
      const note = document.createElement('span');
      note.textContent = t('图注范围不确定，仅预览');
      actions.append(note);
    } else if (selected.has(choice.id)) edit(t('移出解释'), false);
    else if (selected.size < 2) edit(t('加入解释'), true);
    else {
      const neighbours = selectedChoices().filter(c => !c.references.length);
      for (const other of neighbours.length ? neighbours : selectedChoices()) {
        edit(msg`替换${other.name}`, true, other);
      }
    }
    for (const control of actions.querySelectorAll('button')) control.disabled = busy;
  }
  function stopPaint() {
    paint?.abort();
    paint = undefined;
    for (const canvas of panel.querySelectorAll('canvas')) canvas.width = canvas.height = 0;
    panel.replaceChildren();
  }
  let savedScroll: { text:number; image:number; height:number } | undefined;
  function pause() {
    if (paint && panel.firstElementChild && panel.lastElementChild) {
      savedScroll = {
        text: panel.firstElementChild.scrollTop, image: panel.lastElementChild.scrollTop,
        height: panel.offsetHeight,
      };
    }
    stopPaint();
  }
  function showComparison(saved?: typeof savedScroll) {
    if (!open) return;
    stopPaint();
    const { choice, ref } = open;
    const controller = paint = new AbortController();
    const excerpt = document.createElement('p'), mark = document.createElement('mark');
    const source = document.createElement('div');
    excerpt.className = 'passage-cited-text';
    source.className = 'passage-original';
    mark.textContent = focus.slice(ref.start, ref.end);
    excerpt.append(focus.slice(0, ref.start), mark, focus.slice(ref.end));
    panel.append(excerpt, source);
    panel.style.minHeight = saved ? `${saved.height}px` : '';
    const center = () => {
      if (controller.signal.aborted) return;
      if (saved) {
        excerpt.scrollTop = saved.text;
        source.scrollTop = saved.image;
      } else {
        const style = getComputedStyle(excerpt);
        const lineHeight = parseFloat(style.lineHeight), inset = parseFloat(style.paddingTop);
        const y = mark.getBoundingClientRect().top - excerpt.getBoundingClientRect().top + excerpt.scrollTop;
        const start = Math.round((y - inset) / lineHeight) - Math.floor(excerpt.clientHeight / lineHeight / 3);
        excerpt.scrollTop = start > 0 ? inset + start * lineHeight : 0;
      }
    };
    requestAnimationFrame(center);
    const fallback = () => {
      if (controller.signal.aborted) return;
      panel.style.minHeight = '';
      source.textContent = choice.text;
      center();
    };
    if (!ref.render) { fallback(); return; }
    source.textContent = t('正在读取来源…');
    void ref.render(controller.signal).then(image => {
      if (controller.signal.aborted) {
        for (const canvas of image.querySelectorAll('canvas')) canvas.width = canvas.height = 0;
        return;
      }
      panel.style.minHeight = '';
      source.replaceChildren(image);
      center();
    }).catch(fallback);
  }
  function collapse() {
    open = undefined;
    stopPaint();
    redraw();
  }
  redraw();
  return {
    container, selection, collapse, pause,
    includeTerms: () => terms.checked,
    updateTermCount(count: number) { termCount = count; describe(); },
    resume: () => {
      if (open && !paint) showComparison(savedScroll);
      savedScroll = undefined;
    },
    setBusy(value: boolean) {
      if (value !== busy) { busy = value; redraw(); }
    },
  };
}
