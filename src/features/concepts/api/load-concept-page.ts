import { loadConceptFeedback } from '@/features/concepts/api/concept-feedback';
import { loadConceptItems, questionNumbers } from '@/features/concepts/api/concept-items';
import { loadPictureDimensions } from '@/features/concepts/api/concept-pictures';
import { mayChangeText } from '@/features/concepts/api/concept-text';
import type { ConceptAccess } from '@/features/concepts/api/concept-viewer';
import type { ConceptPageData, ConceptText } from '@/features/concepts/components/concept-context';
import { numberQuestions, parseConcept } from '@/features/concepts/markdown/parse-page';
import { normalizeMarkdown } from '@/features/concepts/markdown/parse-topic';
import { visibleTopics } from '@/features/concepts/markdown/visible-topics';
import type { ConceptFeedback, ConceptViewer } from '@/features/concepts/types';
import type { Locale } from '@/types/types';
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
  { isPreview, locale }: { isPreview: boolean; locale: Locale },
): Promise<ConceptPageData> => {
  const { page, viewer } = access;
  // first the feedback, which numbers the questions of a page that was never opened
  const feedback = await loadConceptFeedback(payload, page, viewer);
  return {
    slug: page.slug,
    isPreview,
    locale,
    viewer: toPageViewer(viewer),
    ...(await loadConceptText(payload, access, feedback)),
    feedback,
  };
};
