import type { RegionReport, SurveyAnswer } from '@/features/billing/services/region-report';
import { buildRegionReport } from '@/features/billing/services/region-report';
import type { ForecastAnswer } from '@/features/billing/services/region-report-forecast';
import { renderRegionReportPdf } from '@/features/billing/services/render-region-report';
import {
  FORECAST_FIELD,
  SURVEY_FIELD,
} from '@/features/payload-cms/payload-cms/plugins/form/registration-report-forms';
import type { BillParticipant, FormSubmission } from '@/features/payload-cms/payload-types';
import type { Payload } from 'payload';

/**
 * The regional registration report as a file, shared by the weekly mail and the download in the
 * admin panel, like `weekly-report-document`.
 */

type Answers = ReadonlyMap<string, string>;

const answersOf = (submission: Pick<FormSubmission, 'submissionData'>): Answers =>
  new Map((submission.submissionData ?? []).map(({ field, value }) => [field, value]));

/** The number of persons typed into a field; undefined when there is none to count with. */
const personsOf = (answers: Answers, field: string): number | undefined => {
  const value = Number.parseInt(answers.get(field) ?? '', 10);
  return Number.isNaN(value) || value < 0 ? undefined : value;
};

const hofIdOf = ({ hof }: Pick<FormSubmission, 'hof'>): string | undefined =>
  (typeof hof === 'object' ? hof?.id : hof) ?? undefined;

const findSubmissionsAsking = async (
  payload: Payload,
  field: string,
): Promise<FormSubmission[]> => {
  const { docs } = await payload.find({
    collection: 'form-submissions',
    where: {
      'submissionData.field': { equals: field },
      // answers from before the checkbox have no value
      excludedFromReport: { not_equals: true },
    },
    depth: 0,
    pagination: false,
    select: { submissionData: true, hof: true, createdAt: true },
  });
  return docs as FormSubmission[];
};

/** One answer to the Teilnahmeprognose, without the personal data of the J+S questions. */
export function toForecastAnswer(submission: FormSubmission): ForecastAnswer {
  const answers = answersOf(submission);
  return {
    name: answers.get('local_group_name') ?? '',
    region: answers.get('region') ?? '',
    persons: (personsOf(answers, FORECAST_FIELD) ?? 0) + (personsOf(answers, 'leader_count') ?? 0),
    submittedAt: new Date(submission.createdAt),
    hofId: hofIdOf(submission),
  };
}

/** One answer to the Standortbestimmung; undefined when it belongs to no Hof. */
export function toSurveyAnswer(submission: FormSubmission): SurveyAnswer | undefined {
  const hofId = hofIdOf(submission);
  if (hofId === undefined) return undefined;
  const answers = answersOf(submission);
  const participants = personsOf(answers, SURVEY_FIELD);
  const leaders = personsOf(answers, 'lt_insgesamt');
  return {
    hofId,
    submittedAt: new Date(submission.createdAt),
    reported:
      (personsOf(answers, 'tn_angemeldet') ?? 0) + (personsOf(answers, 'lt_angemeldet') ?? 0),
    expected:
      participants === undefined || leaders === undefined ? undefined : participants + leaders,
    progress: answers.get('stand_anmeldung') ?? '',
    parents: answers.get('elternanlass') ?? '',
    wishes: (answers.get('unterstuetzung') ?? '')
      .split(',')
      .map((wish) => wish.trim())
      .filter((wish) => wish !== ''),
  };
}

/**
 * Loads what the report compares the registrations with. Undefined on a deployment whose
 * Abteilungen never forecast anything, where there is nothing to compare.
 */
export async function findRegionReport(
  payload: Payload,
  participants: BillParticipant[],
  now: Date,
): Promise<RegionReport | undefined> {
  const [forecast, survey, hoefe] = await Promise.all([
    findSubmissionsAsking(payload, FORECAST_FIELD),
    findSubmissionsAsking(payload, SURVEY_FIELD),
    payload.find({
      collection: 'hoefe',
      depth: 0,
      pagination: false,
      select: { name: true, groupId: true, events: true, excludedFromReport: true },
    }),
  ]);
  if (forecast.length === 0) return undefined;

  const excluded = hoefe.docs.filter((hof) => hof.excludedFromReport === true);
  const excludedGroups = new Set(excluded.map((hof) => hof.groupId));
  const excludedEvents = new Set(
    excluded.flatMap((hof) => (hof.events ?? []).map((event) => event.eventId)),
  );
  const reported = hoefe.docs.filter((hof) => hof.excludedFromReport !== true);

  return buildRegionReport(
    {
      // without its Hof a registration would still count, as one nobody could place
      participants: participants.filter(
        ({ eventId, groupId }) =>
          !excludedEvents.has(eventId) && !excludedGroups.has(groupId ?? ''),
      ),
      hoefe: reported.map((hof) => ({
        id: hof.id,
        name: hof.name,
        groupId: hof.groupId,
        eventIds: (hof.events ?? []).map((event) => event.eventId),
      })),
      forecast: forecast.map((submission) => toForecastAnswer(submission)),
      survey: survey.flatMap((submission) => toSurveyAnswer(submission) ?? []),
    },
    now,
  );
}

/** Renders the report and names the file the way the weekly mail attaches it. */
export async function buildRegionReportAttachment(
  report: RegionReport,
): Promise<{ filename: string; content: Buffer }> {
  return {
    filename: `anmeldestand-regionen-${report.generatedAt.toISOString().slice(0, 10)}.pdf`,
    content: await renderRegionReportPdf(report),
  };
}
