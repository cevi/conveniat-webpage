import { getHofDashboardAreas } from '@/features/hof-dashboard/api/hof-dashboard-areas';
import {
  countedSubmissions,
  dashboardTitleOf,
  findDashboardForms,
  idOf,
  isClosedAtDeadline,
  needsAcceptance,
  sortDashboardForms,
  statusOf,
  syncedContactsOf,
} from '@/features/hof-dashboard/api/hof-dashboard-data';
import type { HofDashboardArea, HofEntryStatus } from '@/features/hof-dashboard/constants';
import {
  daysUntil,
  getSubmissionProgress,
  type SubmissionProgress,
} from '@/features/hof-dashboard/utils/submission-progress';
import type { HofName } from '@/features/payload-cms/payload-cms/access-rules/can-access-hof-dashboard';
import type { Form, FormSubmission } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload, type Payload } from 'payload';

const logger = createLogger('hof-dashboard:overview');

/** Most submissions the overview reads over every Hof; far more than the camp will have. */
const MAX_SUBMISSIONS = 20_000;

/**
 * Where one form of a Hof stands for the Ressort: accepted, handed in and waiting for it, or
 * still missing, which includes a form sent back for a revision.
 */
export type HofFormState = 'accepted' | 'waiting' | 'missing';

/** The same for the grid, which tells what was sent back from what was never handed in. */
export type HofGridState = HofFormState | 'revision';

/** Where one Hof stands in one area, as the reviewers' overview counts it. */
export interface HofAreaSummary {
  /** Forms of the area on the dashboard. */
  forms: number;
  /** Forms handed in and not sent back for a revision. */
  done: number;
  /** Forms still missing, or to revise, past their due date. */
  overdue: number;
  /** Submissions that count and wait for the Ressort: handed in or in review. */
  toReview: number;
  /** Submissions that count and are not yet accepted, or not yet final for a form of versions. */
  toAccept: number;
  /** Read by a page of before the grid, which stays open over a release. */
  formStates: HofFormState[];
}

/** A form of the dashboard, as a column of the reviewers' overview. */
export interface HofOverviewForm {
  id: string;
  title: string;
  area: HofDashboardArea;
  deadline: string | undefined;
  daysLeft: number | undefined;
  /** Closed at its due date: nobody can hand it in anymore. */
  closed: boolean;
}

/** One Hof in the reviewers' overview. */
export interface HofOverviewRow {
  id: string;
  name: string;
  /** By tab, for every tab of the dashboard. */
  areas: Record<HofDashboardArea, HofAreaSummary>;
  /** By form, for every form of the dashboard. */
  forms: Record<string, HofGridState>;
  /** The addresses of its AVP, to write to those who have not handed something in. */
  contacts: string[];
  /** A Hof for tests: listed, but not counted. */
  excluded: boolean;
  /**
   * What the Hof's ZIP holds: the files it handed in with any submission of a form on the
   * dashboard, and a PDF of each such submission.
   */
  files: number;
}

/** Done but not everything that counts accepted yet is what still waits for the Ressort. */
const formState = (done: boolean, statuses: readonly HofEntryStatus[]): HofFormState => {
  if (!done) return 'missing';
  return statuses.every((status) => status === 'accepted') ? 'accepted' : 'waiting';
};

export type OverviewSubmission = Pick<
  FormSubmission,
  'id' | 'form' | 'hof' | 'approved' | 'hofReviewStatus' | 'hofFinal'
>;

/** Where one Hof stands with one form, as its own dashboard counts it. */
export const formStanding = (
  form: Form,
  submissionsOfHof: readonly OverviewSubmission[],
  now: Date,
): {
  counted: OverviewSubmission[];
  statuses: HofEntryStatus[];
  progress: SubmissionProgress;
  state: HofFormState;
} => {
  const versions = form.hofDashboard?.entries !== 'entries';
  const counted = countedSubmissions(form, submissionsOfHof);
  const statuses = counted.map((submission) => statusOf(submission));
  const progress = getSubmissionProgress(
    {
      mode: versions ? 'versions' : 'entries',
      deadline: form.hofDashboard?.deadline ?? undefined,
      statuses,
      closed:
        isClosedAtDeadline(form.hofDashboard, now) || (versions && counted[0]?.hofFinal === true),
    },
    now,
  );
  return { counted, statuses, progress, state: formState(progress.state === 'done', statuses) };
};

/** What the Höfe handed in of the given forms, newest first, without the answers. */
export const findOverviewSubmissions = async (
  payload: Payload,
  forms: readonly Form[],
  hofIds: readonly string[],
): Promise<OverviewSubmission[]> => {
  if (forms.length === 0 || hofIds.length === 0) return [];
  const submissions = await payload.find({
    collection: 'form-submissions',
    where: {
      and: [{ form: { in: forms.map((form) => form.id) } }, { hof: { in: hofIds } }],
    },
    sort: '-createdAt',
    depth: 0,
    limit: MAX_SUBMISSIONS,
    overrideAccess: true,
    select: { form: true, hof: true, approved: true, hofReviewStatus: true, hofFinal: true },
  });
  if (submissions.totalDocs > submissions.docs.length) {
    logger.warn('The Höfe have more submissions than the overview reads', {
      'hof_dashboard.submissions': submissions.totalDocs,
    });
  }
  return submissions.docs;
};

/**
 * Where every given Hof stands, area by area, for the reviewers: how many forms it has handed
 * in, how many are overdue, and what still waits for the Ressort, and where it stands with
 * every form. Counted as each Hof's own dashboard counts them.
 */
export const getHofOverview = async (
  hoefe: readonly HofName[],
  locale: Locale,
): Promise<{ forms: HofOverviewForm[]; hoefe: HofOverviewRow[] }> => {
  const payload = await getPayload({ config });
  const [areas, dashboardForms, hofDocuments] = await Promise.all([
    getHofDashboardAreas(payload),
    findDashboardForms(payload, locale),
    payload.find({
      collection: 'hoefe',
      where: { id: { in: hoefe.map((hof) => hof.id) } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      select: { addressManagerEmails: true, addressManagers: true, excludedFromReport: true },
    }),
  ]);
  const storedHoefe = new Map(hofDocuments.docs.map((hof) => [hof.id, hof]));
  // a form whose tab is gone shows nowhere, see the summaries below
  const areaOrder = areas.map((area) => area.id);
  const forms = sortDashboardForms(dashboardForms, locale).toSorted(
    (a, b) =>
      areaOrder.indexOf(a.hofDashboard?.area ?? '') - areaOrder.indexOf(b.hofDashboard?.area ?? ''),
  );

  const stored = await findOverviewSubmissions(
    payload,
    forms,
    hoefe.map((hof) => hof.id),
  );

  const { docs: files } =
    stored.length === 0
      ? { docs: [] }
      : await payload.find({
          collection: 'form_collection',
          where: { formSubmission: { in: stored.map((submission) => submission.id) } },
          depth: 0,
          pagination: false,
          overrideAccess: true,
          select: { formSubmission: true },
        });
  const hofOfSubmission = new Map(
    stored.map((submission) => [submission.id, idOf(submission.hof)]),
  );
  const filesByHof = new Map<string, number>();
  for (const submission of stored) {
    const hofId = idOf(submission.hof);
    if (hofId !== undefined) filesByHof.set(hofId, (filesByHof.get(hofId) ?? 0) + 1);
  }
  for (const file of files) {
    const hofId = hofOfSubmission.get(idOf(file.formSubmission) ?? '');
    if (hofId !== undefined) filesByHof.set(hofId, (filesByHof.get(hofId) ?? 0) + 1);
  }

  const now = new Date();
  const rows = hoefe.map((hof): HofOverviewRow => {
    const ofHof = stored.filter((submission) => idOf(submission.hof) === hof.id);
    const standings: Record<string, HofGridState> = {};
    const summaries = Object.fromEntries(
      areas.map(({ id: area }): [HofDashboardArea, HofAreaSummary] => {
        const summary: HofAreaSummary = {
          forms: 0,
          done: 0,
          overdue: 0,
          toReview: 0,
          toAccept: 0,
          formStates: [],
        };
        for (const form of forms) {
          if (form.hofDashboard?.area !== area) continue;
          const versions = form.hofDashboard.entries !== 'entries';
          const { counted, statuses, progress, state } = formStanding(form, ofHof, now);
          summary.forms += 1;
          if (progress.state === 'done') summary.done += 1;
          standings[form.id] = progress.gap === 'revision' ? 'revision' : state;
          summary.formStates.push(state);
          if (progress.state === 'overdue') summary.overdue += 1;
          summary.toReview += statuses.filter(
            (status) => status === 'submitted' || status === 'inReview',
          ).length;
          summary.toAccept += counted.filter((submission) =>
            needsAcceptance(submission, versions),
          ).length;
        }
        return [area, summary];
      }),
    );
    const details = storedHoefe.get(hof.id);
    return {
      id: hof.id,
      name: hof.name,
      areas: summaries,
      forms: standings,
      contacts:
        details === undefined ? [] : syncedContactsOf(details).map((contact) => contact.email),
      excluded: details?.excludedFromReport === true,
      files: filesByHof.get(hof.id) ?? 0,
    };
  });
  return {
    forms: forms.map((form) => {
      const deadline = form.hofDashboard?.deadline ?? undefined;
      return {
        id: form.id,
        title: dashboardTitleOf(form),
        area: form.hofDashboard?.area ?? '',
        deadline,
        daysLeft: deadline === undefined ? undefined : daysUntil(deadline, now),
        closed: isClosedAtDeadline(form.hofDashboard, now),
      };
    }),
    hoefe: rows,
  };
};
