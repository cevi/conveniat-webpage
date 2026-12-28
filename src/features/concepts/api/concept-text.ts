import { conceptError } from '@/features/concepts/api/concept-actions';
import { recordTextChange } from '@/features/concepts/api/concept-text-changes';
import { withConceptLock } from '@/features/concepts/api/concept-version';
import { findPublishedConcept } from '@/features/concepts/api/concept-viewer';
import type { EntryAuthor } from '@/features/concepts/api/entry-author';
import type { StoredTopic } from '@/features/concepts/markdown/parse-page';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import { normalizeMarkdown } from '@/features/concepts/markdown/parse-topic';
import type { ConceptBlock, ConceptViewer } from '@/features/concepts/types';
import { mergeTexts } from '@/features/concepts/utils/merge-text';
import type { ConceptPage } from '@/features/payload-cms/payload-types';
import type { BasePayload } from 'payload';

/*
The published text as the readers change it on the page, several of them at once. Each change comes
with the text it started from and is brought together with what others wrote since, so nobody has to
wait and nobody overwrites anybody. It is written past Payload's own operations: those would make a
version of the page every second. The history is in `concept-text-changes`.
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
    topics.flatMap(({ blocks }) => blocks.flatMap(({ type }) => (SHAPED.has(type) ? [type] : []))),
    problems.map(({ message }) => message.de),
  ]);
};

const brokenSources = (key: string, markdown: string): number =>
  parseConcept([{ key, markdown }]).problems.filter(({ isAboutSource }) => isAboutSource).length;

const withMarkdown = (
  topics: readonly StoredTopic[],
  key: string,
  change: (markdown: string) => string,
): StoredTopic[] =>
  topics.map((topic) =>
    topic.key === key ? { ...topic, markdown: change(topic.markdown ?? '') } : topic,
  );

/** Puts the new text live, and into a draft somebody is working on, which keeps its own changes. */
const saveText = async (
  payload: BasePayload,
  live: ConceptPage,
  topic: string,
  before: string,
  after: string,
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
        version: {
          ...newest.version,
          publishedAt,
          topics: withMarkdown(newest.version.topics ?? [], topic, (draft) =>
            mergeTexts(before, normalizeMarkdown(draft), after),
          ),
        },
      },
    });
  }
  const topics = withMarkdown(live.topics ?? [], topic, () => after) as NonNullable<
    ConceptPage['topics']
  >;
  await payload.db.updateOne({
    collection: 'concept-pages',
    id: live.id,
    returning: false,
    data: { topics: structuredClone(topics), publishedAt, updatedAt: publishedAt },
  });
  return { ...live, topics, publishedAt };
};

/**
 * Changes the text of a topic from `base` to `text`, and answers with the page as it is then, with
 * everything others wrote in the meantime.
 */
export const changeConceptText = async (
  payload: BasePayload,
  slug: string,
  { topic, base, text }: { topic: string; base: string; text: string },
  author: EntryAuthor,
): Promise<ConceptPage> => {
  for (let attempt = 1; attempt <= LOCK_ATTEMPTS; attempt += 1) {
    const changed = await withConceptLock(slug, async () => {
      const live = await findPublishedConcept(payload, slug);
      if (live === undefined) throw conceptError('NOT_FOUND', 'gone');
      if (!mayChangeText(live, author.viewer)) throw conceptError('FORBIDDEN', 'textLocked');
      const stored = live.topics?.find(({ key }) => key === topic);
      if (stored === undefined || stored.archived === true) throw conceptError('NOT_FOUND', 'gone');

      const before = normalizeMarkdown(stored.markdown);
      const after = mergeTexts(normalizeMarkdown(base), normalizeMarkdown(text), before);
      if (after === before) return live;
      if (structureOf(topic, after) !== structureOf(topic, before)) {
        const isSource = brokenSources(topic, after) > brokenSources(topic, before);
        throw conceptError('BAD_REQUEST', isSource ? 'badSource' : 'badText');
      }
      await recordTextChange(payload, { pageId: live.id, topic, before, after }, author);
      return saveText(payload, live, topic, before, after);
    });
    if (changed !== undefined) return changed;
    await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
  }
  throw conceptError('CONFLICT', 'busy');
};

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
  if (change === undefined) throw conceptError('NOT_FOUND', 'gone');
  return changeConceptText(
    payload,
    page.slug,
    { topic: change.topic, base: change.after ?? '', text: change.before ?? '' },
    author,
  );
};
