import { loadConceptItems, syncConceptItems } from '@/features/concepts/api/concept-items';
import {
  loadLastTextChanges,
  recordFirstOutline,
} from '@/features/concepts/api/concept-text-changes';
import { withConceptLock } from '@/features/concepts/api/concept-version';
import type { ParsedConcept } from '@/features/concepts/markdown/parse-page';
import { parseConcept, questionNumbers } from '@/features/concepts/markdown/parse-page';
import { placeText } from '@/features/concepts/markdown/place-text';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import type {
  ConceptClosing,
  ConceptEntry,
  ConceptFeedback,
  ConceptPassage,
  ConceptPin,
  ConceptViewer,
} from '@/features/concepts/types';
import { findPassage, withoutSpaces } from '@/features/concepts/utils/passage';
import type {
  ConceptFeedbackEntry,
  ConceptItem,
  ConceptPage,
} from '@/features/payload-cms/payload-types';
import type { BasePayload } from 'payload';

/** Whether an entry was written by the viewer, who alone may change or delete it. */
export const isOwnEntry = (entry: ConceptFeedbackEntry, viewer: ConceptViewer): boolean =>
  viewer.kind === 'user'
    ? relationId(entry.author) === viewer.userId
    : relationId(entry.guestLink) === viewer.linkId && entry.guestId === viewer.guestId;

/** An entry of an old state, or the place where one stood that is deleted. */
export type StoredEntry = ConceptFeedbackEntry & { isDeleted?: boolean };

const toEntry = (entry: StoredEntry, viewer: ConceptViewer): ConceptEntry => ({
  id: entry.id,
  by: entry.authorName,
  isGuest: relationId(entry.guestLink) !== '',
  isViaClaude: entry.viaMcp === true,
  at: entry.createdAt,
  isEdited: typeof entry.editedAt === 'string',
  text: entry.text,
  isOwn: isOwnEntry(entry, viewer),
  ...(entry.isDeleted === true ? { isDeleted: true } : {}),
});

/**
 * What a page's items and entries amount to for one viewer. A guest whose link hides the answers
 * gets nothing somebody else wrote: no text, no name, no count, and no state or number that would
 * give one away. That a task is done or a question "geklärt" is still told, but not by whom.
 */
export const buildConceptFeedback = ({
  page,
  parsed,
  items,
  entries,
  viewer,
  includesArchived = false,
  textChanges = {},
}: {
  page: Pick<ConceptPage, 'publishedAt'>;
  parsed: ParsedConcept;
  items: readonly ConceptItem[];
  entries: readonly StoredEntry[];
  viewer: ConceptViewer;
  /** whether questions and tasks that are off the page count, for the MCP tools */
  includesArchived?: boolean;
  textChanges?: ConceptFeedback['textChanges'];
}): ConceptFeedback => {
  const seesOthers = viewer.kind === 'user' || viewer.seesOthers;
  const entriesOf = new Map<string, ConceptEntry[]>();
  for (const entry of entries) {
    if (!seesOthers && !isOwnEntry(entry, viewer)) continue;
    const itemId = relationId(entry.item);
    entriesOf.set(itemId, [...(entriesOf.get(itemId) ?? []), toEntry(entry, viewer)]);
  }

  const closingOf = (item: ConceptItem): { closing?: ConceptClosing } => {
    if (typeof item.closedAt !== 'string') return {};
    return {
      closing: {
        at: item.closedAt,
        isViaClaude: item.closedViaMcp === true,
        ...(seesOthers && typeof item.closedByName === 'string' ? { by: item.closedByName } : {}),
      },
    };
  };
  const byKey = (kind: ConceptItem['kind'], key: string): ConceptItem | undefined =>
    items.find((item) => item.kind === kind && item.key === key);

  const numbers = questionNumbers(parsed.questions);
  const questions = parsed.questions
    .filter(({ archived }) => includesArchived || !archived)
    .flatMap(({ key }) => {
      const item = byKey('question', key);
      if (item === undefined) return [];
      const { closing } = closingOf(item);
      const visible = entriesOf.get(item.id) ?? [];
      const answered = visible.length > 0 ? ('answered' as const) : ('open' as const);
      return [
        {
          id: item.id,
          key,
          number: numbers.get(key) ?? 0,
          state: closing === undefined ? answered : ('closed' as const),
          ...(closing === undefined ? {} : { closed: closing }),
          entries: visible,
        },
      ];
    });

  const tasks = parsed.tasks
    .filter(({ archived }) => includesArchived || !archived)
    .map(({ key }) => {
      const item = byKey('task', key);
      const closing = item === undefined ? undefined : closingOf(item).closing;
      return { key, ...(closing === undefined ? {} : { done: closing }) };
    });

  // a comment is there as long as somebody's text is on it
  const comments = items
    .filter(({ id, kind }) => kind === 'pin' && entriesOf.has(id))
    .toSorted((one, other) => (one.number ?? 0) - (other.number ?? 0));
  const lettersOf = new Map<string, string | undefined>();
  const lettersIn = (place: string): string | undefined => {
    if (!lettersOf.has(place)) {
      const text = placeText(parsed, place);
      lettersOf.set(place, text === undefined ? undefined : withoutSpaces(text));
    }
    return lettersOf.get(place);
  };
  const pins: ConceptPin[] = [];
  const passages: ConceptPassage[] = [];
  for (const [index, item] of comments.entries()) {
    const position = index + 1;
    const { closing } = closingOf(item);
    const comment = {
      id: item.id,
      number: seesOthers ? (item.number ?? position) : position,
      ...(closing === undefined ? {} : { closed: closing }),
      entries: entriesOf.get(item.id) ?? [],
    };
    const topic = item.topic ?? '';
    if (typeof item.quote === 'string') {
      const passage = { quote: item.quote, before: item.before ?? '' };
      const isChanged = findPassage(lettersIn(topic) ?? '', passage) === undefined;
      passages.push({ ...comment, ...passage, place: topic, isChanged });
    } else {
      pins.push({ ...comment, picture: item.key, x: item.x ?? 0, y: item.y ?? 0, topic });
    }
  }

  return {
    publishedAt: page.publishedAt ?? undefined,
    questions,
    tasks,
    pins,
    passages,
    textChanges,
  };
};

export const loadConceptEntries = async (
  payload: BasePayload,
  pageId: string,
): Promise<ConceptFeedbackEntry[]> => {
  const { docs } = await payload.find({
    collection: 'concept-feedback',
    where: { page: { equals: pageId } },
    depth: 0,
    pagination: false,
    sort: 'createdAt',
  });
  return docs;
};

/** The feedback on a page as one viewer sees it. */
export const loadConceptFeedback = async (
  payload: BasePayload,
  page: ConceptPage,
  viewer: ConceptViewer,
): Promise<ConceptFeedback> => {
  const parsed = parseConcept(page.topics);
  const [storedItems, entries, { textChanges, hasOutline }] = await Promise.all([
    loadConceptItems(payload, page.id),
    loadConceptEntries(payload, page.id),
    loadLastTextChanges(payload, page.id, viewer),
  ]);
  let items = storedItems;
  if (!hasOutline && page._status === 'published') {
    // another request that has the lock may be at it, and the next one asks again
    await withConceptLock(page.slug, () => recordFirstOutline(payload, page.id));
  }

  const isMissing = [
    ...parsed.questions.map(({ key }) => ['question', key] as const),
    ...parsed.tasks.map(({ key }) => ['task', key] as const),
  ].some(([kind, key]) => !items.some((item) => item.kind === kind && item.key === key));
  if (isMissing && page._status === 'published') {
    await syncConceptItems(payload, page);
    items = await loadConceptItems(payload, page.id);
  }
  return buildConceptFeedback({ page, parsed, items, entries, viewer, textChanges });
};
