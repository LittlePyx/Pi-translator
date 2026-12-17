import type { DocumentConfirmedTerm, DocumentTermSource } from './document-memory-repository';
import { documentIdentity } from './document-identity';
import { normalizeReusedTermKey } from './term-provenance';
import type { LibraryProjects } from '../translation/library-projects';

/** The retained record key is opaque, with no URL, file name, text or credentials. */
export function isPdfLibraryId(id: unknown): id is string {
  return typeof id === 'string' && /^\["pdf","pdf-[a-z0-9]{2,14}","[A-Za-z-]{2,16}","[A-Za-z-]{2,16}","(?:academic|general|literal)","(?:plain|auto|latex)"\]$/u.test(id);
}

export interface ProjectMatch {
  project: string;
  source: string;
  sourceUpdatedAt: number;
  destinationUpdatedAt: number;
}

/** An explicit term membership is more specific than the document's membership.
 * A library-only session can be joined by its original documentIdentity. Never
 * match by a file name, host, project name or the text of a previous paragraph. */
export function projectTermMatcher(
  library: LibraryProjects, destination: string | undefined, language: string,
) {
  if (!isPdfLibraryId(destination) || JSON.parse(destination)[2] !== language) return;
  const to = library.members[destination];
  if (!to?.projects.length) return;
  const projects = new Set(to.projects.filter(id => Object.hasOwn(library.projects, id) && !library.projects[id]!.deleted));
  if (!projects.size) return;
  const restored = new Map<string, string | null>();
  for (const key of Object.keys(library.members)) {
    if (!isPdfLibraryId(key) || JSON.parse(key)[2] !== language) continue;
    const { documentId } = documentIdentity({ pageUrl: '', documentId: 'library:' + key });
    restored.set(documentId, restored.has(documentId) ? null : key);
  }
  return (documentId: string, term: DocumentConfirmedTerm, owner?: string): ProjectMatch | undefined => {
    const confirmed = term.provenance?.confirmed;
    if (confirmed?.documentId !== documentId || confirmed.targetLanguage !== language) return;
    const direct = JSON.stringify(['term', documentId, term.id]);
    const parent = owner ?? restored.get(documentId);
    if (parent === destination) return;
    const source = Object.hasOwn(library.members, direct) ? direct : parent;
    if (!source || (source !== direct && (!isPdfLibraryId(source) || JSON.parse(source)[2] !== language))) return;
    const from = library.members[source];
    const project = from?.projects.find(id => projects.has(id));
    if (!from || !project) return;
    return { project, source, sourceUpdatedAt: from.updatedAt, destinationUpdatedAt: to.updatedAt };
  };
}

export function sameProjectMatch(a: ProjectMatch, b?: ProjectMatch): boolean {
  return !!b && a.project === b.project && a.source === b.source &&
    a.sourceUpdatedAt === b.sourceUpdatedAt && a.destinationUpdatedAt === b.destinationUpdatedAt;
}

/** The chooser and the under-lock recheck must agree on what is unambiguous.
 * A conflict stays blocked even if a later source repeats one of its targets. */
export function uniqueProjectTerms(sources: readonly DocumentTermSource[]) {
  const conflicts = new Set<string>();
  const pending = new Map<string, { documentId: string; term: DocumentConfirmedTerm; projectMatch: ProjectMatch }>();
  for (const source of sources) {
    if (!source.projectMatches) continue;
    for (const term of source.terms) {
      const match = Object.hasOwn(source.projectMatches, term.id) ? source.projectMatches[term.id] : undefined;
      if (!match) continue;
      const key = normalizeReusedTermKey(term.source);
      if (conflicts.has(key)) continue;
      const other = pending.get(key);
      if (other && other.term.target.trim() !== term.target.trim()) {
        conflicts.add(key);
        pending.delete(key);
      } else if (!other || term.updatedAt > other.term.updatedAt) {
        pending.set(key, {documentId: source.documentId, term, projectMatch: match});
      }
    }
  }
  return pending;
}

/** Only offer words new to this document. The complete manual source list
 * remains available, including the suppressed conflicts. */
export function relevantProjectTerms(
  sources: readonly DocumentTermSource[], confirmed: readonly DocumentConfirmedTerm[], contains: (word: string) => boolean,
) {
  const pending = uniqueProjectTerms(sources);
  for (const term of confirmed) pending.delete(normalizeReusedTermKey(term.source));
  const result = [];
  for (const item of [...pending.values()].sort((a,b) => b.term.updatedAt - a.term.updatedAt)) {
    if (contains(item.term.source)) result.push(item);
    if (result.length === 20) break;
  }
  return result;
}
