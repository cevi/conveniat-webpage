import type { EntryAuthor } from '@/features/concepts/api/entry-author';
import { authorshipOf } from '@/features/concepts/api/entry-author';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import type {
  ConceptTextChangeEntry,
  ConceptTextChanger,
  ConceptViewer,
} from '@/features/concepts/types';
import type { ConceptTextChange } from '@/features/payload-cms/payload-types';
import { diffWordsWithSpace } from 'diff';
import type { BasePayload } from 'payload';

/** What somebody types with shorter breaks than this is one change. */
const ONE_CHANGE_MS = 10 * 60_000;

/** Somebody whose text arrived this shortly ago is writing. */
const WRITING_MS = 12_000;

/** How many changes the page shows of a topic. */
const SHOWN_CHANGES = 20;

/** How much is shown around a change. */
const CONTEXT_LETTERS = 60;

type Author = Pick<ConceptTextChange, 'author' | 'guestLink' | 'guestId' | 'viaMcp'>;

const isSameAuthor = (one: Author, other: Author): boolean =>
  relationId(one.author) === relationId(other.author) &&
  relationId(one.guestLink) === relationId(other.guestLink) &&
  (one.guestId ?? '') === (other.guestId ?? '') &&
  (one.viaMcp === true) === (other.viaMcp === true);

/** Notes that the published text of a topic changed. Called while the page is locked. */
export const recordTextChange = async (
  payload: BasePayload,
  {
    pageId,
    topic,
    before,
    after,
  }: { pageId: string; topic: string; before: string; after: string },
  author: EntryAuthor,
): Promise<void> => {
  const authorship = authorshipOf(author);
  const { docs } = await payload.find({
    collection: 'concept-text-changes',
    where: { and: [{ page: { equals: pageId } }, { topic: { equals: topic } }] },
    depth: 0,
    limit: 1,
    sort: '-updatedAt',
  });
  const [last] = docs;
  const goesOn =
    last !== undefined &&
    isSameAuthor(last, authorship) &&
    (last.after ?? '') === before &&
    Date.now() - Date.parse(last.updatedAt) < ONE_CHANGE_MS;
  if (goesOn) {
    await payload.update({
      collection: 'concept-text-changes',
      id: last.id,
      depth: 0,
      data: { after, authorName: author.name },
    });
    return;
  }
  await payload.create({
    collection: 'concept-text-changes',
    depth: 0,
    data: { page: pageId, topic, before, after, ...authorship },
  });
};

const toChanger = (
  change: Omit<ConceptTextChange, 'before' | 'after' | 'topic'>,
  viewer: ConceptViewer,
): ConceptTextChanger => {
  const isOwn =
    viewer.kind === 'user'
      ? relationId(change.author) === viewer.userId
      : relationId(change.guestLink) === viewer.linkId && change.guestId === viewer.guestId;
  const seesName = viewer.kind === 'user' || viewer.seesOthers || isOwn;
  return {
    at: change.updatedAt,
    isViaClaude: change.viaMcp === true,
    isGuest: relationId(change.guestLink) !== '',
    isOwn,
    isWriting: Date.now() - Date.parse(change.updatedAt) < WRITING_MS,
    ...(seesName ? { by: change.authorName } : {}),
  };
};

/** Who last changed each topic of a page, as one viewer may know it. */
export const loadLastTextChanges = async (
  payload: BasePayload,
  pageId: string,
  viewer: ConceptViewer,
): Promise<Record<string, ConceptTextChanger>> => {
  const { docs } = await payload.find({
    collection: 'concept-text-changes',
    where: { page: { equals: pageId } },
    depth: 0,
    pagination: false,
    sort: 'updatedAt',
    select: {
      topic: true,
      author: true,
      authorName: true,
      viaMcp: true,
      guestLink: true,
      guestId: true,
      updatedAt: true,
    },
  });
  // the later ones take the place of the earlier ones
  return Object.fromEntries(
    docs.map((change) => [change.topic, toChanger(change as ConceptTextChange, viewer)]),
  );
};

const shorten = (text: string, isFirst: boolean, isLast: boolean): string => {
  if (text.length <= CONTEXT_LETTERS * 2) return text;
  const start = isFirst ? '' : text.slice(0, CONTEXT_LETTERS);
  const end = isLast ? '' : text.slice(-CONTEXT_LETTERS);
  return `${start} … ${end}`;
};

/** A text with what changed in it, word by word. */
export const compareTexts = (before: string, after: string): ConceptTextChangeEntry['parts'] => {
  const changes = diffWordsWithSpace(before, after);
  return changes.map(({ added, removed, value }, index) => {
    if (added) return { kind: 'added', text: value };
    if (removed) return { kind: 'removed', text: value };
    return { kind: 'same', text: shorten(value, index === 0, index === changes.length - 1) };
  });
};

/** The latest changes, or all since a time, of one topic or of the whole page, the newest first. */
export const findTextChanges = async (
  payload: BasePayload,
  pageId: string,
  { topic, since }: { topic?: string; since?: string } = {},
): Promise<ConceptTextChange[]> => {
  const { docs } = await payload.find({
    collection: 'concept-text-changes',
    where: {
      and: [
        { page: { equals: pageId } },
        ...(topic === undefined ? [] : [{ topic: { equals: topic } }]),
        ...(since === undefined ? [] : [{ updatedAt: { greater_than: since } }]),
      ],
    },
    depth: 0,
    // whoever asks for everything since a time must not miss the older ones
    pagination: since === undefined,
    limit: since === undefined ? SHOWN_CHANGES : 0,
    sort: '-updatedAt',
  });
  return docs;
};

/** The history of a topic for one viewer. */
export const loadTextHistory = async (
  payload: BasePayload,
  pageId: string,
  topic: string,
  viewer: ConceptViewer,
): Promise<ConceptTextChangeEntry[]> => {
  const changes = await findTextChanges(payload, pageId, { topic });
  return changes.map((change) => ({
    id: change.id,
    ...toChanger(change, viewer),
    parts: compareTexts(change.before ?? '', change.after ?? ''),
  }));
};
