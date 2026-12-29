import { buildConceptFeedback } from '@/features/concepts/api/concept-feedback';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import { conceptOverviewTexts as texts } from '@/features/concepts/payload-cms/concept-admin-texts';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import { conceptText, entryAuthor } from '@/features/concepts/texts';
import type { ConceptEntry, ConceptViewer } from '@/features/concepts/types';
import { ROLE_LABELS } from '@/features/payload-cms/payload-cms/access-rules/role-labels';
import type { ConceptPage } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import { formatErrorText } from '@/utils/user-error-message';
import type { BasePayload } from 'payload';

const NEWEST_ENTRIES = 25;

export interface ConceptOverviewEntry {
  id: string;
  at: string;
  by: string;
  isGuest: boolean;
  pageTitle: string;
  about: string;
  text: string;
}

export interface ConceptOverviewPage {
  id: string;
  title: string;
  slug: string;
  isPublished: boolean;
  audience: string[];
  tasks: { open: number; total: number };
  questions: { open: number; total: number };
  lastEntryAt: string | undefined;
}

/** A page that was never published may lack anything but its id. */
type StoredConcept = Partial<ConceptPage> & Pick<ConceptPage, 'id'>;

/** The numbers of the overview count what stands on the published page, as its readers see it. */
export const loadConceptOverview = async (
  payload: BasePayload,
  locale: Locale,
): Promise<{ pages: ConceptOverviewPage[]; newest: ConceptOverviewEntry[] }> => {
  const [pages, items, entries] = await Promise.all([
    payload.find({ collection: 'concept-pages', depth: 0, pagination: false, sort: 'title' }),
    payload.find({ collection: 'concept-items', depth: 0, pagination: false }),
    payload.find({
      collection: 'concept-feedback',
      depth: 0,
      pagination: false,
      sort: 'createdAt',
    }),
  ]);
  // only names and states are read from what this viewer gets, so it need not be a person
  const viewer: ConceptViewer = { kind: 'user', userId: '', name: '', isFullAdmin: true };

  const perPage = pages.docs.map((page: StoredConcept) => {
    const parsed = parseConcept(page.topics);
    const feedback = buildConceptFeedback({
      page,
      parsed,
      items: items.docs.filter((item) => relationId(item.page) === page.id),
      entries: entries.docs.filter((entry) => relationId(entry.page) === page.id),
      viewer,
      includesArchived: true,
    });
    const archived = new Set(
      parsed.questions.filter((entry) => entry.archived).map(({ key }) => key),
    );
    const questions = feedback.questions.filter(({ key }) => !archived.has(key));
    const tasks = feedback.tasks.filter(
      ({ key }) => parsed.tasks.find((task) => task.key === key)?.archived !== true,
    );
    const toRow =
      (about: string) =>
      (entry: ConceptEntry): ConceptOverviewEntry => ({
        id: entry.id,
        at: entry.at,
        by: entryAuthor(entry, locale),
        isGuest: entry.isGuest,
        pageTitle: page.title ?? '',
        about,
        text: entry.text,
      });
    const written = [
      ...feedback.questions.flatMap(({ number, entries: answers }) =>
        answers.map(toRow(conceptText('question', locale, { n: number }))),
      ),
      ...feedback.pins.flatMap(({ picture, entries: comments }) => {
        const caption = parsed.pictures.find(({ key }) => key === picture)?.caption ?? picture;
        return comments.map(toRow(formatErrorText(texts.picture[locale], { caption })));
      }),
      ...feedback.passages.flatMap(({ quote, entries: comments }) =>
        comments.map(toRow(formatErrorText(texts.passage[locale], { quote }))),
      ),
    ].toSorted((one, other) => other.at.localeCompare(one.at));
    return {
      row: {
        id: page.id,
        title: page.title ?? '',
        slug: page.slug ?? '',
        isPublished: page._status === 'published',
        audience: (page.audience ?? []).map((role) => ROLE_LABELS[role][locale]),
        tasks: { open: tasks.filter(({ done }) => done === undefined).length, total: tasks.length },
        questions: {
          open: questions.filter(({ state }) => state === 'open').length,
          total: questions.length,
        },
        lastEntryAt: written[0]?.at,
      },
      written,
    };
  });

  return {
    pages: perPage.map(({ row }) => row),
    newest: perPage
      .flatMap(({ written }) => written)
      .toSorted((one, other) => other.at.localeCompare(one.at))
      .slice(0, NEWEST_ENTRIES),
  };
};
