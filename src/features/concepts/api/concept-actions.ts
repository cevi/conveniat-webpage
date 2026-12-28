import { isOwnEntry } from '@/features/concepts/api/concept-feedback';
import { createConceptPin } from '@/features/concepts/api/concept-items';
import type { EntryAuthor } from '@/features/concepts/api/entry-author';
import { authorshipOf } from '@/features/concepts/api/entry-author';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import { placeText } from '@/features/concepts/markdown/place-text';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import type { ConceptViewer } from '@/features/concepts/types';
import { findPassage, withoutSpaces } from '@/features/concepts/utils/passage';
import type {
  ConceptFeedbackEntry,
  ConceptItem,
  ConceptPage,
} from '@/features/payload-cms/payload-types';
import { createErrorThrower, invariantError } from '@/trpc/error-formatter';
import type { BasePayload } from 'payload';

/*
What the page and the MCP tools both do to the feedback of a concept page. The caller has checked
that the viewer may see the page.
*/

export const conceptError = createErrorThrower(conceptErrorTexts);

/** What an entry is written on. */
export type EntryTarget =
  | { kind: 'question'; key: string }
  | { kind: 'pin'; id: string }
  /** a new comment on a spot of a picture, in percent */
  | { kind: 'spot'; picture: string; x: number; y: number }
  /** a new comment on a passage of the text */
  | { kind: 'passage'; place: string; quote: string; before: string };

const findItem = async (
  payload: BasePayload,
  pageId: string,
  target: { kind: ConceptItem['kind']; key: string } | { id: string },
): Promise<ConceptItem | undefined> => {
  const { docs } = await payload.find({
    collection: 'concept-items',
    where: {
      and: [
        { page: { equals: pageId } },
        ...('id' in target
          ? [{ id: { equals: target.id } }]
          : [{ kind: { equals: target.kind } }, { key: { equals: target.key } }]),
      ],
    },
    depth: 0,
    limit: 1,
  });
  return docs[0];
};

/** The question, task or comment behind a key, if the published page still shows it. */
const findShownItem = async (
  payload: BasePayload,
  page: ConceptPage,
  target: { kind: 'question' | 'task'; key: string },
): Promise<ConceptItem> => {
  const parsed = parseConcept(page.topics);
  const shown = target.kind === 'question' ? parsed.questions : parsed.tasks;
  const isShown = shown.some(({ key, archived }) => key === target.key && !archived);
  const item = isShown ? await findItem(payload, page.id, target) : undefined;
  if (item === undefined) throw conceptError('NOT_FOUND', 'gone');
  return item;
};

const findPin = async (
  payload: BasePayload,
  page: ConceptPage,
  id: string,
  viewer: ConceptViewer,
): Promise<ConceptItem> => {
  const item = await findItem(payload, page.id, { id });
  if (item?.kind !== 'pin') throw conceptError('NOT_FOUND', 'gone');
  if (viewer.kind === 'guest' && !viewer.seesOthers) {
    const { docs } = await payload.find({
      collection: 'concept-feedback',
      where: { item: { equals: id } },
      depth: 0,
      pagination: false,
    });
    // a comment this guest is not told about
    if (!docs.some((entry) => isOwnEntry(entry, viewer))) throw conceptError('NOT_FOUND', 'gone');
  }
  return item;
};

/** Writes an answer or a comment, each as a document of its own. */
export const addConceptEntry = async (
  payload: BasePayload,
  page: ConceptPage,
  target: EntryTarget,
  text: string,
  author: EntryAuthor,
): Promise<ConceptFeedbackEntry> => {
  const { viewer } = author;
  let item: ConceptItem;
  switch (target.kind) {
    case 'question': {
      item = await findShownItem(payload, page, target);
      break;
    }
    case 'pin': {
      item = await findPin(payload, page, target.id, viewer);
      break;
    }
    case 'spot': {
      const picture = parseConcept(page.topics).pictures.find(({ key }) => key === target.picture);
      if (picture === undefined) throw conceptError('NOT_FOUND', 'gone');
      item = await createConceptPin(payload, page.id, { ...target, topic: picture.topicKey });
      break;
    }
    case 'passage': {
      // nobody puts words into the mouth of the concept
      const shown = placeText(parseConcept(page.topics), target.place);
      if (shown === undefined || findPassage(withoutSpaces(shown), target) === undefined) {
        throw conceptError('NOT_FOUND', 'gone');
      }
      item = await createConceptPin(payload, page.id, target);
      break;
    }
  }
  if (typeof item.closedAt === 'string') throw conceptError('CONFLICT', 'closed');

  const entry = await payload.create({
    collection: 'concept-feedback',
    depth: 0,
    data: {
      page: page.id,
      item: item.id,
      text,
      ...authorshipOf(author),
    },
  });
  // the page may have been deleted since the access was checked
  const { totalDocs } = await payload.count({
    collection: 'concept-pages',
    where: { id: { equals: page.id } },
  });
  if (totalDocs === 0) {
    await payload.delete({ collection: 'concept-feedback', id: entry.id, depth: 0 });
    throw conceptError('NOT_FOUND', 'gone');
  }
  return entry;
};

const findOwnEntry = async (
  payload: BasePayload,
  page: ConceptPage,
  id: string,
  viewer: ConceptViewer,
): Promise<ConceptFeedbackEntry> => {
  const { docs } = await payload.find({
    collection: 'concept-feedback',
    where: { and: [{ id: { equals: id } }, { page: { equals: page.id } }] },
    depth: 0,
    limit: 1,
  });
  const [entry] = docs;
  if (entry === undefined) throw conceptError('NOT_FOUND', 'entryGone');
  if (!isOwnEntry(entry, viewer)) {
    throw invariantError('FORBIDDEN', 'An entry on a concept page belongs to somebody else');
  }
  return entry;
};

export const updateConceptEntry = async (
  payload: BasePayload,
  page: ConceptPage,
  id: string,
  text: string,
  viewer: ConceptViewer,
): Promise<void> => {
  const entry = await findOwnEntry(payload, page, id, viewer);
  if (entry.text === text) return;
  const now = new Date().toISOString();
  await payload.db.updateOne({
    collection: 'concept-feedback',
    id: entry.id,
    returning: false,
    data: {
      text,
      editedAt: now,
      updatedAt: now,
      revisions: { $push: { text: entry.text, until: now } },
    },
  });
};

export const deleteConceptEntry = async (
  payload: BasePayload,
  page: ConceptPage,
  id: string,
  viewer: ConceptViewer,
): Promise<void> => {
  const entry = await findOwnEntry(payload, page, id, viewer);
  await payload.delete({ collection: 'concept-feedback', id: entry.id, depth: 0 });
  // the history says that something stood here; the date tells whoever reads over MCP
  const now = new Date().toISOString();
  await payload.db.updateOne({
    collection: 'concept-items',
    id: relationId(entry.item),
    returning: false,
    data: { updatedAt: now, deleted: { $push: { from: entry.createdAt, until: now } } },
  });
};

/**
 * Ticks or unticks a task, or marks a question or comment as "geklärt" and opens it again. Doing
 * what is already done changes nothing, so the first of two people who tick at once is named.
 */
export const setConceptItemClosed = async (
  payload: BasePayload,
  page: ConceptPage,
  target: { kind: 'question' | 'task'; key: string } | { kind: 'pin'; id: string },
  isClosed: boolean,
  { viewer, name, isViaMcp = false }: EntryAuthor,
): Promise<void> => {
  if (viewer.kind !== 'user' || (target.kind !== 'task' && !viewer.isFullAdmin)) {
    throw invariantError('FORBIDDEN', 'Not allowed to close this on a concept page');
  }
  const item =
    target.kind === 'pin'
      ? await findPin(payload, page, target.id, viewer)
      : await findShownItem(payload, page, target);
  if ((typeof item.closedAt === 'string') === isClosed) return;
  const now = new Date().toISOString();
  await payload.db.updateOne({
    collection: 'concept-items',
    id: item.id,
    returning: false,
    data: {
      updatedAt: now,
      ...(isClosed
        ? {
            closedAt: now,
            closedBy: viewer.userId,
            closedByName: name,
            closedViaMcp: isViaMcp,
          }
        : {
            closedAt: null,
            closedBy: null,
            closedByName: null,
            closedViaMcp: false,
            closings: {
              $push: {
                at: item.closedAt,
                byName: item.closedByName,
                viaMcp: item.closedViaMcp,
                until: now,
                untilByName: name,
                untilViaMcp: isViaMcp,
              },
            },
          }),
    },
  });
};
