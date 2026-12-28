import { loadConceptItems, questionNumbers } from '@/features/concepts/api/concept-items';
import type { StoredTopic } from '@/features/concepts/markdown/parse-page';
import { numberQuestions, parseConcept } from '@/features/concepts/markdown/parse-page';
import type { ConceptProblem } from '@/features/concepts/markdown/problems';
import { conceptProblems } from '@/features/concepts/markdown/problems';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import type { BasePayload } from 'payload';

/** The names of the pictures uploaded for a page. */
export const loadPictureKeys = async (
  payload: BasePayload,
  pageId: string,
): Promise<Set<string>> => {
  const { docs } = await payload.find({
    collection: 'concept-images',
    where: { page: { equals: pageId } },
    depth: 0,
    pagination: false,
    select: { key: true },
  });
  return new Set(docs.map(({ key }) => key));
};

/** The questions that have answers and are gone from a text, by their key. */
export const findLostQuestions = async (
  payload: BasePayload,
  pageId: string,
  topics: readonly StoredTopic[],
): Promise<string[]> => {
  const present = new Set(parseConcept(topics).questions.map(({ key }) => key));
  const items = await loadConceptItems(payload, pageId);
  const gone = items.filter(({ kind, key }) => kind === 'question' && !present.has(key));
  if (gone.length === 0) return [];
  const { docs } = await payload.find({
    collection: 'concept-feedback',
    where: { item: { in: gone.map(({ id }) => id) } },
    depth: 0,
    pagination: false,
    select: { item: true },
  });
  const answered = new Set(docs.map(({ item }) => relationId(item)));
  return gone.filter(({ id }) => answered.has(id)).map(({ key }) => key);
};

/**
 * Everything that keeps a text from being published: mistakes in its Markdown, pictures nobody
 * uploaded, questions with answers it no longer holds.
 */
export const checkConceptText = async (
  payload: BasePayload,
  pageId: string | undefined,
  topics: readonly StoredTopic[],
): Promise<ConceptProblem[]> => {
  const { problems, pictures, questions } = parseConcept(topics);
  const uploaded =
    pageId === undefined ? new Set<string>() : await loadPictureKeys(payload, pageId);
  const missing = pictures.filter(({ key }) => !uploaded.has(key));
  if (pageId === undefined) {
    return [...problems, ...missing.map(({ key }) => conceptProblems.unknownPicture(key))];
  }

  const [lost, items] = await Promise.all([
    findLostQuestions(payload, pageId, topics),
    loadConceptItems(payload, pageId),
  ]);
  return [
    ...problems,
    ...missing.map(({ key }) => conceptProblems.unknownPicture(key)),
    ...numberQuestions(questions, questionNumbers(items)).problems,
    ...lost.map((key) => conceptProblems.questionHasAnswers(key)),
  ];
};
