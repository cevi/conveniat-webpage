import {
  buildConceptFeedback,
  loadConceptFeedback,
} from '@/features/concepts/api/concept-feedback';
import { loadEntriesAt, loadPageAt } from '@/features/concepts/api/concept-history';
import { loadConceptItems, questionNumbers } from '@/features/concepts/api/concept-items';
import { loadPictureDimensions } from '@/features/concepts/api/concept-pictures';
import { isUndoable, mayChangeText } from '@/features/concepts/api/concept-text';
import { isSameOutline, outlineOf, topicText } from '@/features/concepts/api/concept-text-changes';
import type { ConceptAccess } from '@/features/concepts/api/concept-viewer';
import type {
  ConceptPageData,
  ConceptText,
  PastConcept,
} from '@/features/concepts/components/concept-context';
import { CONCEPT_LOCALE } from '@/features/concepts/constants';
import { compareBlocks, compareTopics } from '@/features/concepts/markdown/compare-topics';
import { numberQuestions, parseConcept } from '@/features/concepts/markdown/parse-page';
import { normalizeMarkdown } from '@/features/concepts/markdown/parse-topic';
import { visibleTopics } from '@/features/concepts/markdown/visible-topics';
import type { ConceptFeedback, ConceptViewer } from '@/features/concepts/types';
import type { ConceptPage } from '@/features/payload-cms/payload-types';
import type { BasePayload } from 'payload';

const toPageViewer = (viewer: ConceptViewer): ConceptPageData['viewer'] =>
  viewer.kind === 'user'
    ? { kind: 'user', isFullAdmin: viewer.isFullAdmin }
    : { kind: 'guest', seesOthers: viewer.seesOthers };

/** The text of a page with what belongs to it, which the browser asks for again when it changed. */
export const loadConceptText = async (
  payload: BasePayload,
  { page, viewer }: ConceptAccess,
  feedback: ConceptFeedback,
): Promise<ConceptText> => {
  const parsed = parseConcept(page.topics);
  const [items, dimensions] = await Promise.all([
    loadConceptItems(payload, page.id),
    loadPictureDimensions(payload, page.id),
  ]);
  // the names of pictures that are only in a draft stay on the server
  const named = new Set([
    ...parsed.pictures.map(({ key }) => key),
    ...feedback.pins.map(({ picture }) => picture),
  ]);
  const topics = visibleTopics(parsed);
  const shown = new Set(parsed.topics.map(({ key }) => key));
  return {
    title: page.title,
    publishedAt: page.publishedAt ?? undefined,
    topics,
    tasks: parsed.tasks.filter(({ archived }) => !archived),
    pictures: parsed.pictures.map(({ key, caption, topicKey }) => ({ key, caption, topicKey })),
    dimensions: Object.fromEntries(Object.entries(dimensions).filter(([key]) => named.has(key))),
    // a draft may hold questions that get their number only when it is published
    numbers: Object.fromEntries(
      numberQuestions(
        parsed.questions.filter(({ archived }) => !archived),
        questionNumbers(items),
      ).numbers,
    ),
    markdowns: mayChangeText(page, viewer)
      ? Object.fromEntries(
          (page.topics ?? []).flatMap(({ key, markdown }) =>
            shown.has(key) ? [[key, normalizeMarkdown(markdown)] as const] : [],
          ),
        )
      : {},
  };
};

/** Everything the browser needs to show a page to one viewer, and nothing that viewer may not see. */
export const loadConceptPage = async (
  payload: BasePayload,
  access: ConceptAccess,
  { isPreview }: { isPreview: boolean },
): Promise<ConceptPageData> => {
  const { page, viewer } = access;
  // first the feedback, which numbers the questions of a page that was never opened
  const feedback = await loadConceptFeedback(payload, page, viewer);
  return {
    slug: page.slug,
    isReadOnly: isPreview,
    locale: CONCEPT_LOCALE,
    viewer: toPageViewer(viewer),
    ...(await loadConceptText(payload, access, feedback)),
    feedback,
  };
};

/** Whether two states of a page have the same title and show the same topics in the same order. */
const hasSameShape = (one: ConceptPage, other: ConceptPage): boolean => {
  const [first, second] = [one, other].map((state) => {
    const { title, topics } = outlineOf(state);
    return { title, topics: topics.filter(({ archived }) => !archived) };
  });
  return isSameOutline(first ?? null, second ?? null);
};

/**
 * The page as it was at a time, for one viewer. In the topics of `changes`, what these changed is
 * marked in the text.
 */
export const loadPastConcept = async (
  payload: BasePayload,
  { page, viewer }: ConceptAccess,
  { at, changes }: { at: string; changes: readonly string[] },
): Promise<PastConcept> => {
  const [past, { items, entries }, { docs }] = await Promise.all([
    loadPageAt(payload, page, at),
    loadEntriesAt(payload, page.id, at),
    payload.find({
      collection: 'concept-text-changes',
      where: { and: [{ id: { in: [...changes] } }, { page: { equals: page.id } }] },
      depth: 0,
      pagination: false,
    }),
  ]);
  const feedback = buildConceptFeedback({
    page: past,
    parsed: parseConcept(past.topics),
    items,
    entries,
    viewer,
  });
  const textBefore = new Map(docs.map(({ topic, before }) => [topic, before ?? '']));
  const former = {
    ...past,
    topics: (past.topics ?? []).map((topic) => ({
      ...topic,
      markdown: textBefore.get(topic.key) ?? topic.markdown,
    })),
  };
  const [text, before] = await Promise.all([
    loadConceptText(payload, { page: past, viewer }, feedback),
    loadConceptText(payload, { page: former, viewer }, feedback),
  ]);

  const mayRestore = mayChangeText(page, viewer);
  const differing = (past.topics ?? []).filter(
    ({ key, markdown, archived }) =>
      archived !== true &&
      (topicText(page, key) !== normalizeMarkdown(markdown) ||
        page.topics?.find((topic) => topic.key === key)?.archived === true),
  );
  return {
    text: {
      ...text,
      topics: text.topics.map((topic) => {
        const other = before.topics.find(({ key }) => key === topic.key);
        // a topic that is new as a whole is not marked word for word
        return other === undefined || textBefore.get(topic.key) === ''
          ? topic
          : compareTopics(other, topic);
      }),
      tasks: compareBlocks(before.tasks, text.tasks) as ConceptText['tasks'],
      dimensions: { ...before.dimensions, ...text.dimensions },
      markdowns: {},
    },
    feedback,
    restorable: {
      page:
        mayRestore &&
        (past.topics ?? []).length > 0 &&
        (differing.length > 0 || !hasSameShape(page, past)),
      topics: mayRestore ? differing.map(({ key }) => key) : [],
    },
    undoable: mayRestore
      ? docs.filter((change) => isUndoable(change)).map((change) => change.id)
      : [],
  };
};
