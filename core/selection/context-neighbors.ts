const BOUNDARY = [
  'body,main,article,section,aside,header,footer,nav,div,p,li,ul,ol,blockquote,td,th,figure,figcaption,pre',
  'h1,h2,h3,h4,h5,h6,br,hr,button,select,input,textarea,script,style,noscript,svg',
  '[role="heading"],[role="paragraph"],[role="button"],[hidden],[aria-hidden="true"]',
  '[data-pi-bilingual-translation],[data-pi-bilingual-error],[data-pi-bilingual-pending]',
  '[data-private="true"],[data-sensitive="true"],template,[contenteditable="true"],iframe,object,canvas',
].join(',');

function boundary(node: Node): boolean {
  if (!(node instanceof Element)) return false;
  if (node.matches(BOUNDARY)) return true;
  // Pages often keep the original and translated runs side by side in
  // the DOM. A CSS-hidden run must not bias the lookup or be saved with
  // the example. A display:contents wrapper still has visible children.
  const style = node.ownerDocument.defaultView?.getComputedStyle(node);
  return style?.display === 'none' || style?.visibility === 'hidden' ||
    style?.visibility === 'collapse' || style?.contentVisibility === 'hidden' ||
    style?.opacity === '0';
}

/** Read outwards from the real range. Only visible inline text in this block
 * may contribute. Limit both text size and the number of visited nodes. */
export function adjacentText(node: Node, offset: number, scope: Element, before: boolean, limit: number): string {
  let text = '';
  if (node instanceof Text) {
    text = before ? node.data.slice(Math.max(0, offset - limit), offset) : node.data.slice(offset, offset + limit);
  }
  let next: Node | null = node.childNodes[before ? offset - 1 : offset] ?? null;
  for (let visits = 0; visits < 96 && text.length < limit; visits++) {
    if (!next) {
      if (node === scope || boundary(node) || !node.parentNode) break;
      next = before ? node.previousSibling : node.nextSibling;
      if (!next) {
        node = node.parentNode;
        continue;
      }
    }
    if (boundary(next)) break;
    node = next;
    if (node instanceof Text) {
      const remaining = limit - text.length;
      text = before ? node.data.slice(-remaining) + text : text + node.data.slice(0, remaining);
    }
    next = before ? node.lastChild : node.firstChild;
  }
  return text;
}
