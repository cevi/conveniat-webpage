import type { StoredTopic } from '@/features/concepts/markdown/parse-page';
import { numberQuestions, parseConcept } from '@/features/concepts/markdown/parse-page';
import type { ConceptItem } from '@/features/payload-cms/payload-types';
import { createLogger } from '@/utils/server-logger';
import type { BasePayload } from 'payload';
import { ValidationError } from 'payload';

const logger = createLogger('concepts');

/** How often a write is repeated that lost against another one for the same number. */
const MAX_ATTEMPTS = 8;

type ItemKind = ConceptItem['kind'];

/** Every question, task and comment a page has or ever had. */
export const loadConceptItems = async (
  payload: BasePayload,
  pageId: string,
): Promise<ConceptItem[]> => {
  const { docs } = await payload.find({
    collection: 'concept-items',
    where: { page: { equals: pageId } },
    depth: 0,
    pagination: false,
    sort: 'createdAt',
  });
  return docs;
};

/** The numbers the questions of a page have, by their key. */
export const questionNumbers = (items: readonly ConceptItem[]): Map<string, number> =>
  new Map(
    items.flatMap(({ kind, key, number }) =>
      kind === 'question' && typeof number === 'number' ? [[key, number] as const] : [],
    ),
  );

/** Creates an item, or answers undefined when another request took its key or number first. */
const createItem = async (
  payload: BasePayload,
  data: Omit<ConceptItem, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<ConceptItem | undefined> => {
  try {
    return await payload.create({ collection: 'concept-items', data, depth: 0 });
  } catch (error: unknown) {
    // Payload reports the duplicate key of a unique index as a failed validation
    if (error instanceof ValidationError) return undefined;
    throw error;
  }
};

const uidOf = (pageId: string, kind: ItemKind, key: string): string => `${pageId}/${kind}/${key}`;

/**
 * Gives every question and task on a published page its document. Running it again changes
 * nothing, so it also repairs a page whose publishing was cut off in between.
 */
export const syncConceptItems = async (
  payload: BasePayload,
  page: { id: string; topics?: StoredTopic[] | null },
): Promise<void> => {
  const { questions, tasks } = parseConcept(page.topics);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const items = await loadConceptItems(payload, page.id);
    const known = new Set(items.map(({ kind, key }) => `${kind}/${key}`));
    const { numbers } = numberQuestions(questions, questionNumbers(items));
    const missing = [
      ...questions.map(({ key }) => ({ kind: 'question' as const, key, number: numbers.get(key) })),
      ...tasks.map(({ key }) => ({ kind: 'task' as const, key, number: undefined })),
    ].filter(({ kind, key }) => !known.has(`${kind}/${key}`));

    let hasLost = false;
    for (const { kind, key, number } of missing) {
      const uid = uidOf(page.id, kind, key);
      const created = await createItem(payload, {
        page: page.id,
        kind,
        key,
        uid,
        ...(number === undefined
          ? { numberUid: uid }
          : { number, numberUid: uidOf(page.id, kind, `nr-${number}`) }),
      });
      if (created === undefined) {
        hasLost = true;
        break;
      }
    }
    if (!hasLost) return;
  }
  logger.error('Could not number the questions of a concept page', { 'concept_page.id': page.id });
};

/** What a new comment is on: a spot of a picture or a passage of the text. */
export type CommentPlace =
  | { picture: string; x: number; y: number; topic: string }
  | { place: string; quote: string; before: string };

/**
 * Puts a numbered comment on a picture or a passage. The numbers run over the whole page, so "Kommentar 7" is
 * one comment. Two people may do so at the same moment, so the number is
 * taken by the unique index and a loser takes the next one.
 */
export const createConceptPin = async (
  payload: BasePayload,
  pageId: string,
  comment: CommentPlace,
): Promise<ConceptItem> => {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const { docs } = await payload.find({
      collection: 'concept-items',
      where: {
        and: [{ page: { equals: pageId } }, { kind: { equals: 'pin' } }],
      },
      depth: 0,
      limit: 1,
      sort: '-number',
    });
    const number = (docs[0]?.number ?? 0) + 1;
    const uid = uidOf(pageId, 'pin', String(number));
    const created = await createItem(payload, {
      page: pageId,
      kind: 'pin',
      number,
      uid,
      numberUid: uid,
      ...('picture' in comment
        ? { key: comment.picture, x: comment.x, y: comment.y, topic: comment.topic }
        : {
            key: `text:${comment.place}`,
            topic: comment.place,
            quote: comment.quote,
            before: comment.before,
          }),
    });
    if (created !== undefined) return created;
  }
  throw new Error('Could not number a comment on a concept page');
};

/** Deletes what belongs to a page that is being deleted. */
export const deleteConceptData = async (payload: BasePayload, pageId: string): Promise<void> => {
  for (const collection of [
    'concept-items',
    'concept-guest-links',
    'concept-images',
    'concept-text-changes',
  ] as const) {
    await payload.delete({
      collection,
      where: { page: { equals: pageId } },
      context: { deletesConceptPage: true },
    });
  }
};
