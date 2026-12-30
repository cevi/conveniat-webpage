import type { StoredEntry } from '@/features/concepts/api/concept-feedback';
import { isOwnEntry, loadConceptEntries } from '@/features/concepts/api/concept-feedback';
import { loadConceptItems } from '@/features/concepts/api/concept-items';
import type { PageOutline } from '@/features/concepts/api/concept-text-changes';
import {
  isSameAuthor,
  isSameOutline,
  outlineChangeOf,
  outlineOf,
  textDuring,
  toChanger,
  topicText,
} from '@/features/concepts/api/concept-text-changes';
import { parseConcept, questionNumbers } from '@/features/concepts/markdown/parse-page';
import { parseTopic } from '@/features/concepts/markdown/parse-topic';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import type {
  ConceptHistory,
  ConceptHistoryEvent,
  ConceptHistoryStop,
  ConceptViewer,
} from '@/features/concepts/types';
import type {
  ConceptFeedbackEntry,
  ConceptItem,
  ConceptPage,
  ConceptTextChange,
} from '@/features/payload-cms/payload-types';
import type { BasePayload } from 'payload';

/*
The history of a whole page. Nothing here is a copy of the page: every change of a text says what
was before it, and entries and items keep what they were, so a state is the page of today with
everything taken back that came after it.
*/

/** What one person publishes at once is written topic by topic, within this time. */
const AT_ONCE_MS = 5000;

/** The changes of a page without their texts, the oldest first. */
const listChanges = async (payload: BasePayload, pageId: string): Promise<ConceptTextChange[]> => {
  const { docs } = await payload.find({
    collection: 'concept-text-changes',
    where: { page: { equals: pageId } },
    depth: 0,
    pagination: false,
    sort: 'updatedAt',
    select: {
      topic: true,
      outline: true,
      restoredFrom: true,
      author: true,
      authorName: true,
      viaMcp: true,
      guestLink: true,
      guestId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return docs as ConceptTextChange[];
};

/** The page as it was published at a time; without topics when it was not published yet. */
export const loadPageAt = async (
  payload: BasePayload,
  live: ConceptPage,
  at: string,
): Promise<ConceptPage> => {
  // of every topic, and as '' of the outline, the first change that was not complete at that time
  const next = new Map<string, ConceptTextChange>();
  for (const change of await listChanges(payload, live.id)) {
    const topic = change.topic ?? '';
    if (change.updatedAt > at && !next.has(topic)) next.set(topic, change);
  }
  const { docs } = await payload.find({
    collection: 'concept-text-changes',
    where: {
      id: { in: [...next].flatMap(([topic, { id }]) => (topic === '' ? [] : [id])) },
    },
    depth: 0,
    pagination: false,
  });
  const texts = new Map(docs.map((change) => [change.topic, textDuring(change, at)]));

  const outlineChange = next.get('');
  const outline =
    outlineChange === undefined ? outlineOf(live) : outlineChangeOf(outlineChange)?.before;
  return {
    ...live,
    title: outline?.title ?? live.title,
    publishedAt: at,
    topics: (outline?.topics ?? []).flatMap(({ key, archived }) => {
      const markdown = texts.get(key) ?? topicText(live, key);
      return markdown === '' ? [] : [{ key, markdown, archived }];
    }),
  };
};

const entryAt = (entry: ConceptFeedbackEntry, at: string): StoredEntry => {
  const { revisions, editedAt } = entry;
  const isEdited =
    (typeof editedAt === 'string' && editedAt <= at) ||
    revisions?.some(({ until }) => until <= at) === true;
  return {
    ...entry,
    text: revisions?.find(({ until }) => until > at)?.text ?? entry.text,
    editedAt: isEdited ? at : null,
  };
};

const itemAt = (item: ConceptItem, at: string): ConceptItem => {
  if (typeof item.closedAt === 'string' && item.closedAt <= at) return item;
  const closing = item.closings?.find((entry) => entry.at <= at && entry.until > at);
  return {
    ...item,
    closedAt: closing?.at ?? null,
    closedByName: closing?.byName ?? null,
    closedViaMcp: closing?.viaMcp ?? null,
  };
};

/** The answers, comments and ticks of a page as they were at a time. */
export const loadEntriesAt = async (
  payload: BasePayload,
  pageId: string,
  at: string,
): Promise<{ items: ConceptItem[]; entries: StoredEntry[] }> => {
  const [items, entries] = await Promise.all([
    loadConceptItems(payload, pageId),
    loadConceptEntries(payload, pageId),
  ]);
  const deleted = items.flatMap((item) =>
    (item.deleted ?? [])
      .filter(({ from, until }) => from <= at && until > at)
      .map(({ from }, index): StoredEntry => ({
        id: `${item.id}-${index}`,
        page: pageId,
        item: item.id,
        text: '',
        authorName: '',
        createdAt: from,
        updatedAt: from,
        isDeleted: true,
      })),
  );
  return {
    items: items.map((item) => itemAt(item, at)),
    entries: [
      ...entries.filter(({ createdAt }) => createdAt <= at).map((entry) => entryAt(entry, at)),
      ...deleted,
    ].toSorted((one, other) => one.createdAt.localeCompare(other.createdAt)),
  };
};

type Stop = Omit<ConceptHistoryStop, 'topics'> & { topics: string[] };

const NOBODY_NAMED = { isGuest: false, isViaClaude: false } as const;

const shownTopics = (outline: PageOutline | null | undefined): string[] =>
  (outline?.topics ?? []).flatMap(({ key, archived }) => (archived ? [] : [key]));

/** What was published, written or brought back at once. */
const toTextStop = (changes: ConceptTextChange[], viewer: ConceptViewer): Stop[] => {
  const last = changes.at(-1);
  if (last === undefined) return [];
  const outline = changes.map((change) => outlineChangeOf(change)).find(Boolean);
  const texts = changes.flatMap(({ id, topic }) =>
    typeof topic === 'string' ? [{ id, topic }] : [],
  );
  const [before, after] = [shownTopics(outline?.before), shownTopics(outline?.after)];
  const added = after.filter((key) => !before.includes(key));
  const removed = before.filter((key) => !after.includes(key));
  const edited = texts
    .map(({ topic }) => topic)
    .filter((key) => !added.includes(key) && !removed.includes(key));

  const isRestored = typeof last.restoredFrom === 'string';
  // of a page that came for the first time or came back, no topic stands for the others
  const isWholePage = outline?.before === null || (isRestored && outline !== undefined);
  const topics = isWholePage ? [] : [...edited, ...added, ...removed];
  const eventOf = (): ConceptHistoryEvent => {
    if (outline?.before === null) return 'published';
    if (isRestored) return 'restored';
    if (topics.length === 0) return 'outlineChanged';
    if (topics.length === added.length) return 'topicsAdded';
    return topics.length === removed.length ? 'topicsRemoved' : 'textChanged';
  };

  const { by, isGuest, isViaClaude } = toChanger(last, viewer);
  return [
    {
      id: last.id,
      at: last.updatedAt,
      event: eventOf(),
      ...(by === undefined ? {} : { by }),
      isGuest,
      isViaClaude,
      topics,
      changes: texts,
      ...(typeof last.restoredFrom === 'string' ? { restoredFrom: last.restoredFrom } : {}),
    },
  ];
};

const textStops = (changes: readonly ConceptTextChange[], viewer: ConceptViewer): Stop[] => {
  const groups: ConceptTextChange[][] = [];
  for (const change of changes) {
    const outline = outlineChangeOf(change);
    // the first note of a page's outline changes nothing
    if (outline !== undefined && isSameOutline(outline.before, outline.after)) continue;
    const group = groups.at(-1);
    const last = group?.at(-1);
    const isAtOnce =
      group !== undefined &&
      last !== undefined &&
      isSameAuthor(last, change) &&
      (last.restoredFrom ?? '') === (change.restoredFrom ?? '') &&
      Date.parse(change.updatedAt) - Date.parse(last.updatedAt) < AT_ONCE_MS &&
      group.every(({ topic }) => topic !== change.topic);
    if (isAtOnce) group.push(change);
    else groups.push([change]);
  }
  return groups.flatMap((group) => toTextStop(group, viewer));
};

/** What people wrote and closed, without anything a guest may not know of. */
const feedbackStops = (
  items: readonly ConceptItem[],
  entries: readonly ConceptFeedbackEntry[],
  viewer: ConceptViewer,
  numbers: ReadonlyMap<string, number>,
): Stop[] => {
  const seesOthers = viewer.kind === 'user' || viewer.seesOthers;
  const visible = entries.filter((entry) => seesOthers || isOwnEntry(entry, viewer));
  const entriesOf = Map.groupBy(visible, ({ item }) => relationId(item));
  const pins = items
    .filter(({ id, kind }) => kind === 'pin' && (seesOthers || entriesOf.has(id)))
    .toSorted((one, other) => (one.number ?? 0) - (other.number ?? 0));

  return items.flatMap((item): Stop[] => {
    if (item.kind === 'pin' && !pins.includes(item)) return [];
    const number = seesOthers ? (item.number ?? 0) : pins.indexOf(item) + 1;
    const shared = {
      topics: [],
      changes: [],
      ...(item.kind === 'question'
        ? { item: { kind: item.kind, key: item.key, number: numbers.get(item.key) } }
        : {}),
      ...(item.kind === 'pin' ? { item: { kind: item.kind, id: item.id, number } } : {}),
    };
    const closing = (
      event: 'close' | 'open',
      at: string,
      name: string | null | undefined,
      isViaMcp: boolean | null | undefined,
    ): Stop => ({
      ...shared,
      id: `${item.id}-${event}-${at}`,
      at,
      event: {
        close: item.kind === 'task' ? ('taskDone' as const) : ('settled' as const),
        open: item.kind === 'task' ? ('taskReopened' as const) : ('reopened' as const),
      }[event],
      ...(seesOthers && typeof name === 'string' ? { by: name } : {}),
      isGuest: false,
      isViaClaude: isViaMcp === true,
    });

    const written = entriesOf.get(item.id) ?? [];
    const firstAt = [
      ...written.map(({ createdAt }) => createdAt),
      ...(item.deleted ?? []).map(({ from }) => from),
    ].toSorted()[0];
    return [
      ...written.flatMap((entry): Stop[] => {
        const author = {
          ...shared,
          by: entry.authorName,
          isGuest: relationId(entry.guestLink) !== '',
          isViaClaude: entry.viaMcp === true,
        };
        const comment = entry.createdAt === firstAt ? 'commented' : 'replied';
        return [
          {
            ...author,
            id: entry.id,
            at: entry.createdAt,
            event: item.kind === 'question' ? 'answered' : comment,
          },
          ...(entry.revisions ?? []).map(({ until }) => ({
            ...author,
            id: `${entry.id}-${until}`,
            at: until,
            event: 'entryChanged' as const,
          })),
        ];
      }),
      ...(seesOthers ? (item.deleted ?? []) : []).map(({ until }) => ({
        ...shared,
        ...NOBODY_NAMED,
        id: `${item.id}-deleted-${until}`,
        at: until,
        event: 'entryDeleted' as const,
      })),
      ...(item.closings ?? []).flatMap((entry) => [
        closing('close', entry.at, entry.byName, entry.viaMcp),
        closing('open', entry.until, entry.untilByName, entry.untilViaMcp),
      ]),
      ...(typeof item.closedAt === 'string'
        ? [closing('close', item.closedAt, item.closedByName, item.closedViaMcp)]
        : []),
    ];
  });
};

/** The titles of topics, also of those the page has no more. */
const loadTitles = async (
  payload: BasePayload,
  page: ConceptPage,
  keys: ReadonlySet<string>,
): Promise<Map<string, string>> => {
  const titles = new Map<string, string>();
  for (const key of keys) {
    let markdown = topicText(page, key);
    if (markdown === '') {
      const { docs } = await payload.find({
        collection: 'concept-text-changes',
        where: { and: [{ page: { equals: page.id } }, { topic: { equals: key } }] },
        depth: 0,
        limit: 1,
        sort: '-updatedAt',
      });
      markdown = docs[0]?.before ?? '';
    }
    const heading = markdown.trimStart().split('\n')[0] ?? '';
    titles.set(key, parseTopic(key, heading).topic.title);
  }
  return titles;
};

/** Every point in the history of a page as one viewer may know it. */
export const loadConceptHistory = async (
  payload: BasePayload,
  page: ConceptPage,
  viewer: ConceptViewer,
): Promise<ConceptHistory> => {
  const [changes, items, entries] = await Promise.all([
    listChanges(payload, page.id),
    loadConceptItems(payload, page.id),
    loadConceptEntries(payload, page.id),
  ]);
  const first = changes.find((change) => outlineChangeOf(change) !== undefined);
  const isKnownFromStart = first !== undefined && outlineChangeOf(first)?.before === null;
  const numbers = questionNumbers(parseConcept(page.topics).questions);
  const stops = [
    ...textStops(changes, viewer),
    ...feedbackStops(items, entries, viewer, numbers),
  ].toSorted((one, other) => one.at.localeCompare(other.at));
  if (!isKnownFromStart) {
    stops.unshift({
      ...NOBODY_NAMED,
      id: 'start',
      at: page.createdAt,
      event: 'start',
      topics: [],
      changes: [],
    });
  }
  const titles = await loadTitles(payload, page, new Set(stops.flatMap(({ topics }) => topics)));
  return {
    stops: stops.map((stop) => ({
      ...stop,
      topics: stop.topics.map((key) => ({ key, title: titles.get(key) ?? key })),
    })),
    ...(isKnownFromStart ? {} : { exactSince: first?.createdAt ?? new Date().toISOString() }),
  };
};
