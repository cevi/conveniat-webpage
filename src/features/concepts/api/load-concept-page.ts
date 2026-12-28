import { loadConceptFeedback } from '@/features/concepts/api/concept-feedback';
import { loadConceptItems, questionNumbers } from '@/features/concepts/api/concept-items';
import { loadPictureDimensions } from '@/features/concepts/api/concept-pictures';
import type { ConceptAccess } from '@/features/concepts/api/concept-viewer';
import type { ConceptPageData } from '@/features/concepts/components/concept-context';
import { numberQuestions, parseConcept } from '@/features/concepts/markdown/parse-page';
import { visibleTopics } from '@/features/concepts/markdown/visible-topics';
import type { ConceptViewer } from '@/features/concepts/types';
import type { Locale } from '@/types/types';
import type { BasePayload } from 'payload';

const toPageViewer = (viewer: ConceptViewer): ConceptPageData['viewer'] =>
  viewer.kind === 'user'
    ? { kind: 'user', isFullAdmin: viewer.isFullAdmin }
    : { kind: 'guest', seesOthers: viewer.seesOthers };

/** Everything the browser needs to show a page to one viewer, and nothing that viewer may not see. */
export const loadConceptPage = async (
  payload: BasePayload,
  { page, viewer }: ConceptAccess,
  { isPreview, locale }: { isPreview: boolean; locale: Locale },
): Promise<ConceptPageData> => {
  const parsed = parseConcept(page.topics);
  // first the feedback, which numbers the questions of a page that was never opened
  const feedback = await loadConceptFeedback(payload, page, viewer);
  const [items, dimensions] = await Promise.all([
    loadConceptItems(payload, page.id),
    loadPictureDimensions(payload, page.id),
  ]);
  // the names of pictures that are only in a draft stay on the server
  const named = new Set([
    ...parsed.pictures.map(({ key }) => key),
    ...feedback.pins.map(({ picture }) => picture),
  ]);
  return {
    slug: page.slug,
    title: page.title,
    publishedAt: page.publishedAt ?? undefined,
    isPreview,
    locale,
    viewer: toPageViewer(viewer),
    topics: visibleTopics(parsed),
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
    feedback,
  };
};
