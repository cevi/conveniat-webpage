import { checkConceptText, findLostQuestions } from '@/features/concepts/api/check-concept-text';
import { conceptError } from '@/features/concepts/api/concept-actions';
import { loadPageAt } from '@/features/concepts/api/concept-history';
import { syncConceptItems } from '@/features/concepts/api/concept-items';
import {
  isSameOutline,
  outlineOf,
  recordPageChange,
  recordTextChange,
  topicText,
} from '@/features/concepts/api/concept-text-changes';
import { conceptVersion, withConceptLock } from '@/features/concepts/api/concept-version';
import { findPublishedConcept } from '@/features/concepts/api/concept-viewer';
import type { EntryAuthor } from '@/features/concepts/api/entry-author';
import { authorshipOf } from '@/features/concepts/api/entry-author';
import { flowShape } from '@/features/concepts/markdown/flow';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import {
  archiveBlock,
  cutBlock,
  normalizeMarkdown,
} from '@/features/concepts/markdown/parse-topic';
import type { ConceptBlock, ConceptViewer } from '@/features/concepts/types';
import { mergeTexts } from '@/features/concepts/utils/merge-text';
import type { ConceptPage, ConceptTextChange } from '@/features/payload-cms/payload-types';
import { randomBytes } from 'node:crypto';
import type { BasePayload } from 'payload';

/*
The published text as the readers change it on the page, several of them at once. Each change comes
with the text it started from and is brought together with what others wrote since, so nobody has to
wait and nobody overwrites anybody. It is written past Payload's own operations: those would make a
version of the page every second. The history is in `concept-text-changes`, and an old state is
brought back the same way.
*/

/** How often and how long a change waits for another one on the same page. */
const LOCK_ATTEMPTS = 25;
const LOCK_WAIT_MS = 80;

/** Whether somebody who may see a page may also change its text. */
export const mayChangeText = (
  page: Pick<ConceptPage, 'textLocked'>,
  viewer: ConceptViewer,
): boolean => page.textLocked !== true || (viewer.kind === 'user' && viewer.isFullAdmin);

/** The blocks somebody made up; a change of the text neither adds nor takes one. */
const SHAPED = new Set<ConceptBlock['type']>(['appTeam', 'pictures', 'steps']);

/** What of a topic is more than text: answers, ticks and comments hang on it. */
const structureOf = (key: string, markdown: string): string => {
  const { questions, tasks, pictures, topics, problems } = parseConcept([{ key, markdown }]);
  return JSON.stringify([
    questions.map((question) => [question.key, question.archived, question.fixedNumber]),
    tasks.map((task) => [task.key, task.archived]),
    pictures.map((picture) => picture.key),
    topics.flatMap(({ blocks }) =>
      blocks.flatMap((block) => {
        if (block.type === 'flow') return [flowShape(block.steps)];
        return SHAPED.has(block.type) ? [block.type] : [];
      }),
    ),
    problems.map(({ message }) => message.de),
  ]);
};

const brokenSources = (key: string, markdown: string): number =>
  parseConcept([{ key, markdown }]).problems.filter(({ isAboutSource }) => isAboutSource).length;

type StoredTopics = NonNullable<ConceptPage['topics']>;

/** The title and the topics of a page as they are after a change. */
interface NextState {
  title: string;
  topics: StoredTopics;
}

const findTopic = (
  topics: StoredTopics | null | undefined,
  key: string,
): StoredTopics[number] | undefined => topics?.find((topic) => topic.key === key);

/** Brings a change of the live page into a draft somebody is working on, which keeps its own. */
const intoDraft = (draft: ConceptPage, live: ConceptPage, next: NextState): NextState => {
  const isSameList = isSameOutline(
    outlineOf({ topics: draft.topics ?? [] }),
    outlineOf({ topics: live.topics ?? [] }),
  );
  const added = next.topics.filter(
    ({ key }) =>
      findTopic(live.topics, key) === undefined && findTopic(draft.topics, key) === undefined,
  );
  const topics = isSameList ? next.topics : [...(draft.topics ?? []), ...added];
  return {
    title: draft.title === live.title ? next.title : draft.title,
    topics: topics.map((topic) => {
      const [inDraft, inNext] = [
        findTopic(draft.topics, topic.key),
        findTopic(next.topics, topic.key),
      ];
      if (inDraft === undefined || inNext === undefined) return topic;
      return {
        ...topic,
        markdown: mergeTexts(
          topicText(live, topic.key),
          normalizeMarkdown(inDraft.markdown),
          normalizeMarkdown(inNext.markdown),
        ),
      };
    }),
  };
};

/** Puts the changed page live, and the change into a draft somebody is working on. */
const savePage = async (
  payload: BasePayload,
  live: ConceptPage,
  next: NextState,
): Promise<ConceptPage> => {
  const publishedAt = new Date(
    Math.max(Date.now(), Date.parse(live.publishedAt ?? '1970-01-01') + 1),
  ).toISOString();
  const { docs } = await payload.db.findVersions<ConceptPage>({
    collection: 'concept-pages',
    where: { and: [{ parent: { equals: live.id } }, { latest: { equals: true } }] },
    limit: 1,
    pagination: false,
  });
  const [newest] = docs;
  if (newest !== undefined) {
    await payload.db.updateVersion({
      collection: 'concept-pages',
      id: newest.id,
      returning: false,
      versionData: {
        createdAt: newest.createdAt,
        latest: true,
        parent: live.id,
        updatedAt: publishedAt,
        version: { ...newest.version, publishedAt, ...intoDraft(newest.version, live, next) },
      },
    });
  }
  await payload.db.updateOne({
    collection: 'concept-pages',
    id: live.id,
    returning: false,
    data: { ...structuredClone(next), publishedAt, updatedAt: publishedAt },
  });
  return { ...live, ...next, publishedAt };
};

/** Runs a change of the live page once nobody else is at it, if its author may change the text. */
const changeLivePage = async (
  payload: BasePayload,
  slug: string,
  { viewer }: EntryAuthor,
  change: (live: ConceptPage) => Promise<ConceptPage>,
): Promise<ConceptPage> => {
  for (let attempt = 1; attempt <= LOCK_ATTEMPTS; attempt += 1) {
    const changed = await withConceptLock(slug, async () => {
      const live = await findPublishedConcept(payload, slug);
      if (live === undefined) throw conceptError('NOT_FOUND', 'gone');
      if (!mayChangeText(live, viewer)) throw conceptError('FORBIDDEN', 'textLocked');
      return change(live);
    });
    if (changed !== undefined) return changed;
    await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
  }
  throw conceptError('CONFLICT', 'busy');
};

/**
 * Changes the text of a topic from `base` to `text`, and answers with the page as it is then, with
 * everything others wrote in the meantime.
 */
export const changeConceptText = (
  payload: BasePayload,
  slug: string,
  { topic, base, text }: { topic: string; base: string; text: string },
  author: EntryAuthor,
): Promise<ConceptPage> =>
  changeLivePage(payload, slug, author, async (live) => {
    const stored = live.topics?.find(({ key }) => key === topic);
    if (stored === undefined || stored.archived === true) throw conceptError('NOT_FOUND', 'gone');

    const before = normalizeMarkdown(stored.markdown);
    const after = mergeTexts(normalizeMarkdown(base), normalizeMarkdown(text), before);
    if (after === before) return live;
    if (structureOf(topic, after) !== structureOf(topic, before)) {
      const isSource = brokenSources(topic, after) > brokenSources(topic, before);
      throw conceptError('BAD_REQUEST', isSource ? 'badSource' : 'badText');
    }
    await recordTextChange(
      payload,
      { pageId: live.id, topic, before, after },
      authorshipOf(author),
    );
    return savePage(payload, live, {
      title: live.title,
      topics: (live.topics ?? []).map((entry) =>
        entry.key === topic ? { ...entry, markdown: after } : entry,
      ),
    });
  });

type Topic = StoredTopics[number];

/** A topic of an old state for the live page, in the place of the one that is there today. */
const bringBack = (live: ConceptPage, topic: Topic): Topic => ({
  // the database gives every row of a list an id
  id: live.topics?.find(({ key }) => key === topic.key)?.id ?? randomBytes(12).toString('hex'),
  key: topic.key,
  markdown: topic.markdown,
  archived: topic.archived === true,
});

/**
 * The topics of an old state. Those that were added since go off the page and stay in the text,
 * without the questions and tasks the old state has itself.
 */
const allTopicsOf = (live: ConceptPage, past: ConceptPage): Topic[] => {
  const topics = (past.topics ?? []).map((topic) => bringBack(live, topic));
  const { questions, tasks } = parseConcept(topics);
  const added = (live.topics ?? []).filter(({ key }) => topics.every((topic) => topic.key !== key));
  return [
    ...topics,
    ...added.map((topic) => {
      let markdown = normalizeMarkdown(topic.markdown);
      for (const { key } of questions)
        markdown = cutBlock(markdown, 'frage', key)?.rest ?? markdown;
      for (const { key } of tasks) markdown = cutBlock(markdown, 'aufgabe', key)?.rest ?? markdown;
      return { ...topic, markdown, archived: true };
    }),
  ];
};

/** The topics of today with one of them as it was, which comes back where it stood if it is gone. */
const withTopicOf = (live: ConceptPage, past: ConceptPage, key: string): Topic[] => {
  const index = past.topics?.findIndex((topic) => topic.key === key) ?? -1;
  const former = past.topics?.[index];
  if (former === undefined) throw conceptError('NOT_FOUND', 'gone');
  const topics = live.topics ?? [];
  const topic = bringBack(live, former);
  if (topics.some((entry) => entry.key === key)) {
    return topics.map((entry) => (entry.key === key ? topic : entry));
  }
  const before = past.topics
    ?.slice(0, index)
    .findLast((entry) => topics.some((other) => other.key === entry.key));
  return topics.toSpliced(topics.findIndex((entry) => entry.key === before?.key) + 1, 0, topic);
};

/** Keeps the questions people answered since, off the page, so that their answers are not lost. */
const keepAnswered = async (
  payload: BasePayload,
  live: ConceptPage,
  topics: Topic[],
): Promise<Topic[]> => {
  const lost = await findLostQuestions(payload, live.id, topics);
  return topics.map((topic) => {
    const blocks = lost.flatMap(
      (key) => cutBlock(topicText(live, topic.key), 'frage', key)?.block ?? [],
    );
    return blocks.length === 0
      ? topic
      : {
          ...topic,
          markdown: [topic.markdown.trimEnd(), ...blocks.map((block) => archiveBlock(block))].join(
            '\n\n',
          ),
        };
  });
};

/**
 * Brings the page, or one topic of it, back to what it was at a time. Answers, comments and ticks
 * stay as they are, and it is a change in the history like any other.
 */
export const restoreConcept = (
  payload: BasePayload,
  slug: string,
  { at, topic }: { at: string; topic?: string | undefined },
  author: EntryAuthor,
): Promise<ConceptPage> =>
  changeLivePage(payload, slug, author, async (live) => {
    const past = await loadPageAt(payload, live, at);
    if ((past.topics ?? []).length === 0) throw conceptError('NOT_FOUND', 'gone');
    const topics = await keepAnswered(
      payload,
      live,
      topic === undefined ? allTopicsOf(live, past) : withTopicOf(live, past, topic),
    );
    const next = { title: topic === undefined ? past.title : live.title, topics };
    if (conceptVersion(next) === conceptVersion(live)) return live;
    const problems = await checkConceptText(payload, live.id, topics);
    if (problems.length > 0) throw conceptError('CONFLICT', 'notRestorable');

    await recordPageChange(
      payload,
      { pageId: live.id, before: live, after: next, restoredFrom: at },
      authorshipOf(author),
    );
    const restored = await savePage(payload, live, next);
    await syncConceptItems(payload, restored);
    return restored;
  });

/** Whether a change can be taken back on its own: whatever people answer to was there before it. */
export const isUndoable = ({
  topic,
  before,
  after,
}: Pick<ConceptTextChange, 'topic' | 'before' | 'after'>): boolean =>
  typeof topic === 'string' && structureOf(topic, before ?? '') === structureOf(topic, after ?? '');

/** Takes back one change of the history and keeps what was written since. */
export const undoTextChange = async (
  payload: BasePayload,
  page: ConceptPage,
  id: string,
  author: EntryAuthor,
): Promise<ConceptPage> => {
  const { docs } = await payload.find({
    collection: 'concept-text-changes',
    where: { and: [{ id: { equals: id } }, { page: { equals: page.id } }] },
    depth: 0,
    limit: 1,
  });
  const [change] = docs;
  if (typeof change?.topic !== 'string') throw conceptError('NOT_FOUND', 'gone');
  return changeConceptText(
    payload,
    page.slug,
    { topic: change.topic, base: change.after ?? '', text: change.before ?? '' },
    author,
  );
};
