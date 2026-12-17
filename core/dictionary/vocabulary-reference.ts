import { sameLookupText } from './lookup-identity';
import { savedLookupReference } from './offline-lexicon';
import type { VocabularyRecord } from './vocabulary-repository';

/** An explicit collection is evidence, not a terminology instruction. Only
 * surface one meaning if all matching records in the allowed scope agree. */
export function savedReadingReference(
  records: readonly VocabularyRecord[], word: string, targetLanguage: string,
): VocabularyRecord | undefined {
  let selected: VocabularyRecord | undefined;
  for (const record of records) {
    if (record.targetLanguage !== targetLanguage || !sameLookupText(record.word, word)) continue;
    if (!record.meaning.trim() || record.meaning.length > 120 || /[\r\n$\\{}⟦⟧]/u.test(record.meaning) ||
        savedLookupReference(record)?.exactMeaning) return;
    if (selected && selected.meaning.trim() !== record.meaning.trim()) return;
    if (!selected || record.updatedAt > selected.updatedAt) selected = record;
  }
  return selected;
}
