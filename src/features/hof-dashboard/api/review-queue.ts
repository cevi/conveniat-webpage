import {
  countedSubmissions,
  dashboardTitleOf,
  findDashboardForms,
  idOf,
  statusOf,
} from '@/features/hof-dashboard/api/hof-dashboard-data';
import type { HofDashboardArea } from '@/features/hof-dashboard/constants';
import type { HofName } from '@/features/payload-cms/payload-cms/access-rules/can-access-hof-dashboard';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';

const logger = createLogger('hof-dashboard:review-queue');

/** Most submissions the queue reads over every Hof; far more than the camp will have. */
const MAX_SUBMISSIONS = 20_000;

/** One submission that waits for the Ressort. */
export interface ReviewQueueItem {
  id: string;
  hof: HofName;
  /** The answer that names it, such as a stand's name. */
  title: string | undefined;
  submittedAt: string;
}

/** A form with what waits of it, the longest waiting first. */
export interface ReviewQueueForm {
  id: string;
  title: string;
  area: HofDashboardArea;
  items: ReviewQueueItem[];
}

/**
 * What waits for the Ressort, form by form: every submission that counts and is handed in or in
 * review. Only names leave here; the answers load with the Hof's dashboard.
 */
export const getReviewQueue = async (
  hoefe: readonly HofName[],
  locale: Locale,
): Promise<ReviewQueueForm[]> => {
  const payload = await getPayload({ config });
  const forms = await findDashboardForms(payload, locale);
  if (forms.length === 0 || hoefe.length === 0) return [];

  const { docs, totalDocs } = await payload.find({
    collection: 'form-submissions',
    where: {
      and: [
        { form: { in: forms.map((form) => form.id) } },
        { hof: { in: hoefe.map((hof) => hof.id) } },
      ],
    },
    sort: '-createdAt',
    depth: 0,
    limit: MAX_SUBMISSIONS,
    overrideAccess: true,
    select: {
      form: true,
      hof: true,
      approved: true,
      hofReviewStatus: true,
      hofFinal: true,
      createdAt: true,
    },
  });

  if (totalDocs > docs.length) {
    logger.warn('The Höfe have more submissions than the inbox reads', {
      'hof_dashboard.submissions': totalDocs,
    });
  }
  const byHof = Map.groupBy(docs, (submission) => idOf(submission.hof));
  const waiting = forms.map((form) => ({
    form,
    submissions: hoefe.flatMap((hof) =>
      countedSubmissions(form, byHof.get(hof.id) ?? []).flatMap((submission) => {
        const status = statusOf(submission);
        return status === 'submitted' || status === 'inReview' ? [{ hof, submission }] : [];
      }),
    ),
  }));

  // only of what waits: the answers of all the others are many, and nobody reads them here
  const named = waiting
    .filter(({ form }) => (form.hofDashboard?.titleField ?? '') !== '')
    .flatMap(({ submissions }) => submissions.map(({ submission }) => submission.id));
  const { docs: answers } =
    named.length === 0
      ? { docs: [] }
      : await payload.find({
          collection: 'form-submissions',
          where: { id: { in: named } },
          depth: 0,
          pagination: false,
          overrideAccess: true,
          select: { submissionData: true },
        });
  const answersOf = new Map(answers.map(({ id, submissionData }) => [id, submissionData]));

  return waiting
    .map(({ form, submissions }): ReviewQueueForm => {
      const titleField = form.hofDashboard?.titleField ?? '';
      const items = submissions.map(({ hof, submission }): ReviewQueueItem => {
        const title = answersOf
          .get(submission.id)
          ?.find(({ field }) => field === titleField)
          ?.value.trim();
        return {
          id: submission.id,
          hof: { id: hof.id, name: hof.name },
          title: title === undefined || title === '' ? undefined : title,
          submittedAt: submission.createdAt,
        };
      });
      return {
        id: form.id,
        title: dashboardTitleOf(form),
        area: form.hofDashboard?.area ?? '',
        items: items.toSorted((a, b) => a.submittedAt.localeCompare(b.submittedAt)),
      };
    })
    .filter((form) => form.items.length > 0)
    .toSorted((a, b) =>
      (a.items[0]?.submittedAt ?? '').localeCompare(b.items[0]?.submittedAt ?? ''),
    );
};
