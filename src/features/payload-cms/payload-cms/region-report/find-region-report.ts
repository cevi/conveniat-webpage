import {
  FORECAST_FIELD,
  SURVEY_FIELD,
} from '@/features/payload-cms/payload-cms/plugins/form/registration-report-forms';
import type {
  RegionReport,
  ReportParticipant,
  SurveyAnswer,
} from '@/features/payload-cms/payload-cms/region-report/region-report';
import { buildRegionReport } from '@/features/payload-cms/payload-cms/region-report/region-report';
import type { ForecastAnswer } from '@/features/payload-cms/payload-cms/region-report/region-report-forecast';
import { findHofRegions } from '@/features/payload-cms/payload-cms/utils/find-hof-regions';
import type { FormSubmission } from '@/features/payload-cms/payload-types';
import type { Payload } from 'payload';

/**
 * Where the report by region reads from. The billing puts it on paper for the weekly mail, the
 * Hof dashboard shows a region its own part.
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
  participants: ReportParticipant[],
  now: Date,
): Promise<RegionReport | undefined> {
  const [forecast, survey, hoefe, regionsByHof] = await Promise.all([
    findSubmissionsAsking(payload, FORECAST_FIELD),
    findSubmissionsAsking(payload, SURVEY_FIELD),
    payload.find({
      collection: 'hoefe',
      depth: 0,
      pagination: false,
      select: { name: true, groupId: true, events: true, excludedFromReport: true },
    }),
    findHofRegions(payload),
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
        regions: regionsByHof.get(hof.id) ?? [],
      })),
      forecast: forecast.map((submission) => toForecastAnswer(submission)),
      survey: survey.flatMap((submission) => toSurveyAnswer(submission) ?? []),
    },
    now,
  );
}
