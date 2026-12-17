/** A row can change its text without changing its DOM node. Conversely, a
 * framework can replace the node without changing the requested paragraph. */
interface Source {
  element: { tagName: string };
  text: string;
  rowKey?: string;
  hasUnextractableFormula?: boolean;
}

export function paragraphKey(block: Source): string {
  return block.element.tagName + '\0' + block.text;
}

// Reserve unchanged occurrences first. A new copy inserted at the beginning
// must never take the original's actions, visibility or in-flight request.
export function pairParagraphs<T extends Source>(previous: readonly T[], next: readonly T[]) {
  const matches = new Map<T,T>();
  const remaining = new Set(previous);
  const byElement = new Map(previous.map(block => [block.element,block]));
  const key = (item: T) => (item.hasUnextractableFormula ? 'math:' : '') + paragraphKey(item);
  for (const item of next) {
    const old = byElement.get(item.element);
    if (!old || !remaining.has(old) || key(old) !== key(item) || old.rowKey !== item.rowKey) continue;
    matches.set(item,old);
    remaining.delete(old);
  }
  // Only one-to-one moves can transfer a live request. Duplicate text with
  // different results must keep its original identity or wait for inspection.
  function matchUnique(signature: (item: T) => string | undefined) {
    const available = new Map<string,T | null>();
    for (const old of remaining) {
      const id = signature(old);
      if (id) available.set(id,available.has(id) ? null : old);
    }
    const wanted = new Map<string,T | null>();
    for (const item of next) {
      if (matches.has(item)) continue;
      const id = signature(item);
      if (id && available.has(id)) wanted.set(id,wanted.has(id) ? null : item);
    }
    for (const [id,item] of wanted) {
      const old = available.get(id);
      if (!item || !old) continue;
      matches.set(item,old);
      remaining.delete(old);
    }
  }
  if (remaining.size) matchUnique(item => item.rowKey ? item.rowKey + '\0' + key(item) : undefined);
  if (remaining.size) matchUnique(key);
  return { matches, remaining };
}

/** Only the existing anonymous session shape is kept for off-screen rows.
 * Never retain a detached element, its HTML or a copy of the source text. */
export function createParagraphMemory(limit = 1200, maxCharacters = 1_000_000) {
  type Entry = {signature:string; translatedText:string; hidden:boolean};
  const recent = new Map<string,Entry>();
  let characters = 0;
  function forget(signature: string) {
    const old = recent.get(signature);
    if (old) characters -= old.translatedText.length;
    recent.delete(signature);
  }
  function remember(entry: Entry) {
    forget(entry.signature);
    recent.set(entry.signature,entry);
    characters += entry.translatedText.length;
    while (recent.size && (recent.size > limit || characters > maxCharacters)) {
      forget(recent.keys().next().value!);
    }
  }
  return {
    remember, forget,
    entries: () => recent.values(),
    find: (signature: string) => recent.get(signature),
    clear() { recent.clear(); characters = 0; },
  };
}
