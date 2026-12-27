import { getHofDashboardAreas } from '@/features/hof-dashboard/api/hof-dashboard-areas';
import {
  dashboardTitleOf,
  fieldsOf,
  findDashboardForms,
  idOf,
  namesOfUsers,
  reviewLogOf,
  type StoredSubmission,
} from '@/features/hof-dashboard/api/hof-dashboard-data';
import type { HofEntryStatus, HofLogAction } from '@/features/hof-dashboard/constants';
import { searchable } from '@/features/hof-dashboard/utils/searchable';
import type { HofName } from '@/features/payload-cms/payload-cms/access-rules/can-access-hof-dashboard';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';

const logger = createLogger('hof-dashboard:audit-log');

/** Most events one reading of the log returns, and most documents it is built from. */
export const MAX_AUDIT_EVENTS = 2000;
const MAX_DOCUMENTS = 20_000;

/** A change as the log keeps it, with the name of the question or row it is about. */
export interface AuditChange {
  /** The code of the field; `answer` for a question of a form. */
  field: string;
  label: string | undefined;
  from: string | undefined;
  to: string | undefined;
}

/** One thing somebody did. */
export interface AuditEvent {
  id: string;
  at: string;
  /** Empty where nobody was recorded. */
  by: string;
  action: 'submitted' | 'reviewed' | HofLogAction;
  hof: { id: string; name: string } | undefined;
  form: { id: string; title: string } | undefined;
  /** What an answer of the Ressort set. */
  status: HofEntryStatus | undefined;
  final: boolean | undefined;
  comment: string | undefined;
  changes: AuditChange[];
}

const textOf = (value: string | null | undefined): string | undefined =>
  value === null || value === '' ? undefined : value;

/** Every answer of the Ressort to a submission, also to one the log kept them of. */
const reviewEvents = (
  submission: Parameters<typeof reviewLogOf>[0],
  id: string,
  shared: Pick<AuditEvent, 'hof' | 'form' | 'changes'>,
): AuditEvent[] =>
  reviewLogOf(submission).map((change, index): AuditEvent => ({
    id: `${id}-${index}`,
    at: change.at,
    by: change.by,
    action: 'reviewed',
    status: change.status,
    final: change.final,
    comment: change.comment,
    ...shared,
  }));

/**
 * Who did what when, newest first: what was handed in and every answer of the Ressort, from the
 * submissions, and all else from the log. `ofOneHof` leaves out what concerns every Hof, such as
 * a changed deadline. A Hof's own people read nothing of a form that is not on their dashboard.
 */
export const getAuditLog = async ({
  hoefe,
  ofOneHof,
  isReviewer,
  locale,
  search,
  limit,
}: {
  hoefe: readonly HofName[];
  ofOneHof: boolean;
  isReviewer: boolean;
  locale: Locale;
  search: string;
  limit: number;
}): Promise<{ events: AuditEvent[]; total: number }> => {
  const payload = await getPayload({ config });
  const hofIds = hoefe.map((hof) => hof.id);
  const [forms, areas, submissions, log] = await Promise.all([
    findDashboardForms(payload, locale),
    getHofDashboardAreas(payload),
    payload.find({
      collection: 'form-submissions',
      where: { hof: { in: hofIds } },
      sort: '-createdAt',
      depth: 0,
      limit: MAX_DOCUMENTS,
      overrideAccess: true,
      select: {
        form: true,
        hof: true,
        hofReviewLog: true,
        submittedBy: true,
        createdAt: true,
      },
    }),
    payload.find({
      collection: 'hof-dashboard-log',
      // of every Hof, also what concerns none, or one that is gone
      where: ofOneHof ? { hof: { in: hofIds } } : {},
      sort: '-createdAt',
      depth: 0,
      limit: MAX_DOCUMENTS,
      overrideAccess: true,
    }),
  ]);
  if (submissions.totalDocs > submissions.docs.length || log.totalDocs > log.docs.length) {
    logger.warn('The Hof dashboard has a longer history than its log reads', {
      'hof_dashboard.submissions': submissions.totalDocs,
      'hof_dashboard.log_entries': log.totalDocs,
    });
  }
  const formsById = new Map(forms.map((form) => [form.id, form]));
  const hofNames = new Map(hoefe.map((hof) => [hof.id, hof.name]));
  const areaNames = new Map(areas.map((area) => [area.id, area.label[locale]]));
  const stored = submissions.docs as (StoredSubmission & { hof: string | { id: string } })[];
  const submitters = await namesOfUsers(
    payload,
    stored.flatMap((submission) => idOf(submission.submittedBy) ?? []),
  );

  const fromSubmissions = stored.flatMap((submission): AuditEvent[] => {
    const form = formsById.get(idOf(submission.form) ?? '');
    // an answer to a form that is not on the dashboard, only linked to its Hof
    if (form === undefined) return [];
    const hofId = idOf(submission.hof) ?? '';
    const shared = {
      hof: { id: hofId, name: hofNames.get(hofId) ?? '' },
      form: { id: form.id, title: dashboardTitleOf(form) },
      changes: [],
    };
    return [
      {
        id: submission.id,
        at: submission.createdAt,
        by: submitters.get(idOf(submission.submittedBy) ?? '') ?? '',
        action: 'submitted',
        status: undefined,
        final: undefined,
        comment: undefined,
        ...shared,
      },
      ...reviewEvents(submission, submission.id, shared),
    ];
  });

  const fromLog = log.docs.flatMap((entry): AuditEvent[] => {
    const formId = idOf(entry.form);
    const form = formsById.get(formId ?? '');
    if (form === undefined && !isReviewer) return [];
    const hofId = idOf(entry.hof);
    const labels = new Map(
      (form === undefined ? [] : fieldsOf(form)).flatMap((field) =>
        'label' in field && typeof field.label === 'string' ? [[field.name, field.label]] : [],
      ),
    );
    const shared = {
      hof: hofId === undefined ? undefined : { id: hofId, name: entry.hofName ?? '' },
      form:
        formId === undefined
          ? undefined
          : {
              id: formId,
              title: form === undefined ? (entry.formTitle ?? '') : dashboardTitleOf(form),
            },
    };
    const changes = (entry.changes ?? []).map(({ field, label, from, to }): AuditChange => {
      const [kind, name = ''] = field.split('answer:');
      if (kind === '' && name !== '') {
        return {
          field: 'answer',
          label: labels.get(name) ?? name,
          from: textOf(from),
          to: textOf(to),
        };
      }
      const isArea = field.endsWith('.area');
      const named = (value: string | null | undefined): string | undefined => {
        const text = textOf(value);
        return text !== undefined && isArea ? (areaNames.get(text) ?? text) : text;
      };
      return { field, label: textOf(label), from: named(from), to: named(to) };
    });
    return [
      {
        id: entry.id,
        at: entry.createdAt,
        by: entry.actorName ?? '',
        action: entry.action,
        status: undefined,
        final: undefined,
        comment: undefined,
        changes,
        ...shared,
      },
      ...reviewEvents(
        { hofReviewLog: (entry.reviews ?? []) as NonNullable<StoredSubmission['hofReviewLog']> },
        entry.id,
        { ...shared, changes: [] },
      ),
    ];
  });

  const wanted = searchable(search);
  const events = [...fromSubmissions, ...fromLog]
    .filter(
      ({ by, hof, form }) =>
        wanted === '' ||
        [by, hof?.name ?? '', form?.title ?? ''].some((text) => searchable(text).includes(wanted)),
    )
    .toSorted((a, b) => b.at.localeCompare(a.at));
  return { events: events.slice(0, limit), total: events.length };
};
