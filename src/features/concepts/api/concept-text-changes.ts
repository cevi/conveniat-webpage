import type { authorshipOf } from '@/features/concepts/api/entry-author';
import type { StoredTopic } from '@/features/concepts/markdown/parse-page';
import { normalizeMarkdown } from '@/features/concepts/markdown/parse-topic';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import type { ConceptTextChanger, ConceptTextPart, ConceptViewer } from '@/features/concepts/types';
import { sharedEnd, sharedStart } from '@/features/concepts/utils/merge-text';
import type { ConceptTextChange } from '@/features/payload-cms/payload-types';
import { diffWordsWithSpace } from 'diff';
import type { BasePayload } from 'payload';

/** What somebody types with shorter breaks than this is one change. */
const ONE_CHANGE_MS = 10 * 60_000;

/** A change with more saves than this goes on in a new document, as every save writes all of them. */
const MAX_STEPS = 500;

/** Somebody whose text arrived this shortly ago is writing. */
const WRITING_MS = 12_000;

/** How many changes of a page the MCP tools show. */
const SHOWN_CHANGES = 20;

/** How much is shown around a change. */
const CONTEXT_LETTERS = 60;

type Author = Pick<ConceptTextChange, 'author' | 'guestLink' | 'guestId' | 'viaMcp'>;
type Authorship = ReturnType<typeof authorshipOf>;

/** The author of what no person did, like a script or the first note of a page's outline. */
export const NOBODY: Authorship = { authorName: 'System' };

export const isSameAuthor = (one: Author, other: Author): boolean =>
  relationId(one.author) === relationId(other.author) &&
  relationId(one.guestLink) === relationId(other.guestLink) &&
  (one.guestId ?? '') === (other.guestId ?? '') &&
  (one.viaMcp === true) === (other.viaMcp === true);

/** One save of a change: `text` stands where `start` to `end` was in the text before it. */
interface TextStep {
  at: string;
  start: number;
  end: number;
  text: string;
}

const stepBetween = (before: string, after: string): TextStep => {
  const start = sharedStart(before, after);
  const kept = sharedEnd(before.slice(start), after.slice(start));
  return {
    at: new Date().toISOString(),
    start,
    end: before.length - kept,
    text: after.slice(start, after.length - kept),
  };
};

const stepsOf = ({ steps }: Pick<ConceptTextChange, 'steps'>): TextStep[] =>
  Array.isArray(steps) ? (steps as unknown as TextStep[]) : [];

/** The text of a topic at a time before its change was complete. */
export const textDuring = (
  change: Pick<ConceptTextChange, 'before' | 'steps'>,
  at: string,
): string =>
  stepsOf(change)
    .filter((step) => step.at <= at)
    .reduce(
      (text, { start, end, text: insert }) => text.slice(0, start) + insert + text.slice(end),
      change.before ?? '',
    );

/** Notes that the published text of a topic changed. Called while the page is locked. */
export const recordTextChange = async (
  payload: BasePayload,
  {
    pageId,
    topic,
    before,
    after,
    restoredFrom,
  }: { pageId: string; topic: string; before: string; after: string; restoredFrom?: string },
  authorship: Authorship,
): Promise<void> => {
  const { docs } = await payload.find({
    collection: 'concept-text-changes',
    where: { and: [{ page: { equals: pageId } }, { topic: { equals: topic } }] },
    depth: 0,
    limit: 1,
    sort: '-updatedAt',
  });
  const [last] = docs;
  const step = stepBetween(before, after);
  const steps = last === undefined ? [] : stepsOf(last);
  const goesOn =
    last !== undefined &&
    isSameAuthor(last, authorship) &&
    (last.after ?? '') === before &&
    Date.now() - Date.parse(last.updatedAt) < ONE_CHANGE_MS &&
    // a restored state is a change of its own, and one without steps is not known in full
    restoredFrom === undefined &&
    typeof last.restoredFrom !== 'string' &&
    steps.length > 0 &&
    steps.length < MAX_STEPS;
  if (goesOn) {
    await payload.update({
      collection: 'concept-text-changes',
      id: last.id,
      depth: 0,
      data: { after, steps: [...steps, step], authorName: authorship.authorName },
    });
    return;
  }
  await payload.create({
    collection: 'concept-text-changes',
    depth: 0,
    data: {
      page: pageId,
      topic,
      before,
      after,
      steps: [step],
      ...(restoredFrom === undefined ? {} : { restoredFrom }),
      ...authorship,
    },
  });
};

/** What a page consists of besides the texts: its title and which topics it has, in their order. */
export interface PageOutline {
  title: string;
  topics: { key: string; archived: boolean }[];
}

/** `before` is null when the page was published for the first time. */
export interface OutlineChange {
  before: PageOutline | null;
  after: PageOutline;
}

interface PageContent {
  title?: string | null;
  topics?: readonly StoredTopic[] | null;
}

export const outlineOf = ({ title, topics }: PageContent): PageOutline => ({
  title: title ?? '',
  topics: (topics ?? []).map(({ key, archived }) => ({
    key: key ?? '',
    archived: archived === true,
  })),
});

export const isSameOutline = (one: PageOutline | null, other: PageOutline | null): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

/** Reads the outline of a change field by field, as the database keeps no order of them. */
export const outlineChangeOf = ({
  outline,
}: Pick<ConceptTextChange, 'outline'>): OutlineChange | undefined => {
  const stored = outline as unknown as OutlineChange | null | undefined;
  return stored === null || stored === undefined
    ? undefined
    : {
        before: stored.before === null ? null : outlineOf(stored.before),
        after: outlineOf(stored.after),
      };
};

export const topicText = ({ topics }: PageContent, key: string): string =>
  normalizeMarkdown(topics?.find((topic) => topic.key === key)?.markdown ?? '');

/**
 * Notes everything that changed on a published page at once, by publishing or by bringing back an
 * old state. Without `before` the page is published for the first time.
 */
export const recordPageChange = async (
  payload: BasePayload,
  {
    pageId,
    before,
    after,
    restoredFrom,
  }: {
    pageId: string;
    before: PageContent | undefined;
    after: PageContent;
    restoredFrom?: string;
  },
  authorship: Authorship,
): Promise<void> => {
  const restored = restoredFrom === undefined ? {} : { restoredFrom };
  if (before !== undefined) {
    const keys = [...(after.topics ?? []), ...(before.topics ?? [])].flatMap(
      ({ key }) => key ?? [],
    );
    for (const topic of new Set(keys)) {
      const texts = { before: topicText(before, topic), after: topicText(after, topic) };
      if (texts.before === texts.after) continue;
      await recordTextChange(payload, { pageId, topic, ...texts, ...restored }, authorship);
    }
  }
  const outline: OutlineChange = {
    before: before === undefined ? null : outlineOf(before),
    after: outlineOf(after),
  };
  if (isSameOutline(outline.before, outline.after)) return;
  await payload.create({
    collection: 'concept-text-changes',
    depth: 0,
    data: { page: pageId, outline: { ...outline }, ...restored, ...authorship },
  });
};

/**
 * Notes the outline of a published page that has none in its history. From then on every state of
 * the page is known in full. Called while the page is locked.
 */
export const recordFirstOutline = async (payload: BasePayload, pageId: string): Promise<void> => {
  const [{ docs }, { totalDocs }] = await Promise.all([
    payload.find({
      collection: 'concept-pages',
      where: { and: [{ id: { equals: pageId } }, { _status: { equals: 'published' } }] },
      depth: 0,
      limit: 1,
    }),
    payload.count({
      collection: 'concept-text-changes',
      where: { and: [{ page: { equals: pageId } }, { topic: { exists: false } }] },
    }),
  ]);
  const [page] = docs;
  if (page === undefined || totalDocs > 0) return;
  const outline = outlineOf(page);
  await payload.create({
    collection: 'concept-text-changes',
    depth: 0,
    data: { page: pageId, outline: { before: outline, after: outline }, ...NOBODY },
  });
};

/** Whether a published text ever showed a picture, so the history of the page needs it. */
export const hasShownPicture = async (
  payload: BasePayload,
  page: PageContent & { id: string; publishedAt?: string | null },
  key: string,
): Promise<boolean> => {
  const mark = `](bild:${key})`;
  if (
    typeof page.publishedAt === 'string' &&
    page.topics?.some(({ markdown }) => markdown?.includes(mark) === true) === true
  ) {
    return true;
  }
  const { totalDocs } = await payload.count({
    collection: 'concept-text-changes',
    where: {
      and: [
        { page: { equals: page.id } },
        { or: [{ before: { contains: mark } }, { after: { contains: mark } }] },
      ],
    },
  });
  return totalDocs > 0;
};

export const toChanger = (
  change: Author & Pick<ConceptTextChange, 'authorName' | 'updatedAt'>,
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

const hasTopic = <T extends { topic?: string | null }>(
  change: T,
): change is T & { topic: string } => typeof change.topic === 'string';

/**
 * Who last changed each topic of a page, as one viewer may know it, and whether the history of the
 * page has an outline, see `recordFirstOutline`.
 */
export const loadLastTextChanges = async (
  payload: BasePayload,
  pageId: string,
  viewer: ConceptViewer,
): Promise<{ textChanges: Record<string, ConceptTextChanger>; hasOutline: boolean }> => {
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
  return {
    // the later ones take the place of the earlier ones
    textChanges: Object.fromEntries(
      docs
        .filter((change) => hasTopic(change))
        .map((change) => [change.topic, toChanger(change, viewer)]),
    ),
    hasOutline: docs.some((change) => !hasTopic(change)),
  };
};

const shorten = (text: string, isFirst: boolean, isLast: boolean): string => {
  if (text.length <= CONTEXT_LETTERS * 2) return text;
  const start = isFirst ? '' : text.slice(0, CONTEXT_LETTERS);
  const end = isLast ? '' : text.slice(-CONTEXT_LETTERS);
  return `${start} … ${end}`;
};

/** A text with what changed in it, word by word. */
export const compareTexts = (before: string, after: string): ConceptTextPart[] => {
  const changes = diffWordsWithSpace(before, after);
  return changes.map(({ added, removed, value }, index) => {
    if (added) return { kind: 'added', text: value };
    if (removed) return { kind: 'removed', text: value };
    return { kind: 'same', text: shorten(value, index === 0, index === changes.length - 1) };
  });
};

/** The latest changes of the texts of a page, or all since a time, the newest first. */
export const findTextChanges = async (
  payload: BasePayload,
  pageId: string,
  { since }: { since?: string } = {},
): Promise<ConceptTextChange[]> => {
  const { docs } = await payload.find({
    collection: 'concept-text-changes',
    where: {
      and: [
        { page: { equals: pageId } },
        { topic: { exists: true } },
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
