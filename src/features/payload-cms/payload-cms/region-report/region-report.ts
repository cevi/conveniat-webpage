import { REGION_KEYS, REGION_NAMES, isRegionKey } from '@/config/regions';
import {
  WITHOUT_REGION,
  abteilungenOf,
  type ForecastAbteilung,
  type ForecastAnswer,
  type ReportHof,
  type ReportRegionKey,
} from '@/features/payload-cms/payload-cms/region-report/region-report-forecast';
import type { BillParticipant } from '@/features/payload-cms/payload-types';

/**
 * The regional registration report: where every region, Hof and Abteilung stands against the
 * Teilnahmeprognose, and where that leads by the Anmeldeschluss.
 *
 * Free of PDFKit and Payload like `weekly-report`, so what the report claims can be tested
 * without rendering anything. `render-region-report` puts it on paper.
 */

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

/** End of registration, 31 January 2027, Swiss time. */
export const REGISTRATION_DEADLINE = new Date('2027-01-31T23:59:59+01:00');

/** Hardly anybody registers over Christmas and New Year, so the outlook stands still. */
export const HOLIDAYS = {
  from: new Date('2026-12-21T00:00:00+01:00'),
  to: new Date('2027-01-04T00:00:00+01:00'),
};

/**
 * The comparison is the forecast as it stood when the camp was planned on it. Answers that came
 * in later still say which region a Hof is in, but must not move the mark the regions are
 * measured against.
 */
export const FORECAST_BASELINE = new Date('2026-03-17T00:00:00+01:00');

/** How much of their forecast the Abteilungen without any movement are expected to bring. */
const IDLE_SHARE = 1 / 3;

/** The outlook continues the pace of this many weeks. */
const PACE_WEEKS = 2;

const GROWTH_WEEKS = 4;

/** Half a year of weekly points is what the charts can show. */
const MAX_POINTS = 26;

/** The newest answer of a Hof to the Standortbestimmung. */
export interface SurveyAnswer {
  hofId: string;
  submittedAt: Date;
  /** Registered by the Hof's own count, including those not yet in the Cevi.DB. */
  reported: number;
  /** How many the Hof expects in the end; undefined when it gave no usable number. */
  expected: number | undefined;
  progress: string;
  parents: string;
  wishes: string[];
}

/** What the report reads of a registration. */
export type ReportParticipant = Pick<
  BillParticipant,
  'eventId' | 'groupId' | 'status' | 'firstSyncDate' | 'createdAt' | 'syncHistory'
>;

export interface RegionReportInput {
  participants: ReportParticipant[];
  hoefe: ReportHof[];
  forecast: ForecastAnswer[];
  survey: SurveyAnswer[];
}

export interface HofRow {
  id: string;
  name: string;
  /** Every region the Hof is in; more than one for a Hof of Abteilungen from several. */
  regions: ReportRegionKey[];
  /** Abteilungen of the forecast in this Hof; 0 when none could be matched. */
  abteilungen: number;
  forecast: number;
  registered: number;
  growth: number;
  /** Registrations that cannot be billed as they stand, part of `registered`. */
  blocked: number;
  surveyed: boolean;
  /** How many the Hof itself expects in the end, from its newest survey answer. */
  expected: number | undefined;
}

/**
 * What a Hof's registrations are measured against: its own answer to the Standortbestimmung,
 * which is newer and counts the Hof as it is now, else the Teilnahmeprognose of its Abteilungen.
 */
export const hofTarget = (hof: Pick<HofRow, 'expected' | 'forecast'>): number =>
  hof.expected ?? hof.forecast;

/** An Abteilung of the forecast nobody has registered for. */
export interface IdleAbteilung {
  name: string;
  persons: number;
  /** Missing when no Hof could be matched. */
  hofId: string | undefined;
}

export interface RegionRow {
  key: ReportRegionKey;
  label: string;
  abteilungen: number;
  active: number;
  idle: number;
  declined: number;
  forecast: number;
  registered: number;
  growth: number;
  newThisWeek: number;
  /** Registrations that cannot be billed as they stand, part of `registered`. */
  blocked: number;
  /** Registrations at every point of the report's series. */
  series: number[];
  expected: number;
  /** Every Hof of the region, those without a registration as well. */
  hoefe: HofRow[];
  idleAbteilungen: IdleAbteilung[];
}

export interface RegionReportOutlook {
  weeksLeft: number;
  pacePerWeek: number;
  /** What the Höfe that answered expect, as a share of their own forecast. */
  expectationShare: number;
  cautious: number;
  realistic: number;
  optimistic: number;
}

export interface RegionReport {
  generatedAt: Date;
  /** Weekly points, oldest first; the last one is now. */
  points: { date: Date; total: number }[];
  total: number;
  newThisWeek: number;
  /** Registered, but not billable yet; counted the way the general report counts it. */
  blocked: number;
  /** Registered by the Höfe's own count, but not in the Cevi.DB yet. */
  collectedNotEntered: number;
  regions: RegionRow[];
  /** A Hof of two regions counts in both, and here once: the regions may add up to more. */
  totals: Omit<
    RegionRow,
    'key' | 'label' | 'series' | 'hoefe' | 'idleAbteilungen' | 'newThisWeek' | 'blocked'
  > & {
    idlePersons: number;
  };
  surveyedHoefe: number;
  hofCount: number;
  progress: Map<string, number>;
  parents: Map<string, number>;
  wishes: Map<string, number>;
  /** Missing once registration is closed. */
  outlook: RegionReportOutlook | undefined;
}

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

/** Counts how often each value appears, ignoring empty ones. */
const tally = (values: readonly string[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value !== '') counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
};

const shareOf = (region: RegionRow): number =>
  region.forecast === 0 ? -1 : region.registered / region.forecast;

interface Period {
  from: number;
  until: number;
}

interface Registration {
  hofId: string | undefined;
  blocked: boolean;
  /** Oldest first; more than one when somebody left and came back under the same registration. */
  periods: Period[];
}

const BLOCKED_STATUSES: ReadonlySet<string> = new Set([
  'pflichtangaben_missing',
  'invalid_anmeldeangaben',
]);

/** What the report reads of an entry of `syncHistory`, which the billing writes. */
interface HistoryEntry {
  action?: string;
  date?: string;
  diff?: Partial<Record<string, { from: string; to: string }>>;
}

const REMOVAL_ACTIONS = new Set(['removed_detected', 'manually_removed']);

/** From when until when a participant was registered, as far as the history says. */
function periodsOf(participant: ReportParticipant): Period[] {
  const history: unknown = participant.syncHistory;
  const entries = (Array.isArray(history) ? history : []) as HistoryEntry[];
  const start = new Date(participant.firstSyncDate ?? participant.createdAt).getTime();

  const periods: Period[] = [];
  let from: number | undefined = start;
  for (const { action, date, diff } of entries) {
    const time = new Date(date ?? '').getTime();
    if (Number.isNaN(time)) continue;
    if (from !== undefined && REMOVAL_ACTIONS.has(action ?? '')) {
      periods.push({ from, until: time });
      from = undefined;
    } else if (from === undefined && diff?.['status']?.from === 'removed') {
      from = time;
    }
  }

  // the status decides whether somebody is registered now, whatever the history left out
  if (participant.status !== 'removed') {
    periods.push({ from: from ?? periods.pop()?.from ?? start, until: Number.POSITIVE_INFINITY });
  }
  return periods;
}

/** When each participant was registered, and where. */
function registrationsOf(
  participants: readonly ReportParticipant[],
  hoefe: readonly ReportHof[],
): Registration[] {
  const hofByEvent = new Map(hoefe.flatMap((hof) => hof.eventIds.map((id) => [id, hof.id])));
  const hofByGroup = new Map(hoefe.map((hof) => [hof.groupId, hof.id]));

  return participants.map((participant) => ({
    hofId: hofByEvent.get(participant.eventId) ?? hofByGroup.get(participant.groupId ?? ''),
    blocked: BLOCKED_STATUSES.has(participant.status),
    periods: periodsOf(participant),
  }));
}

/** The same weekday and time in the weeks before, as far back as the sync reaches. */
function weeklyDates(now: Date, registrations: readonly Registration[]): Date[] {
  const first = Math.min(
    ...registrations.flatMap(({ periods }) => periods.map((period) => period.from)),
  );
  const dates = [now];
  while (dates.length < MAX_POINTS) {
    const previous = new Date((dates[0] ?? now).getTime() - WEEK_MS);
    if (!Number.isFinite(first) || previous.getTime() < first) break;
    dates.unshift(previous);
  }
  return dates;
}

/** The time registration is really open between two dates, the holidays left out. */
export function openTimeBetween(from: Date, to: Date): number {
  const holidays =
    Math.min(to.getTime(), HOLIDAYS.to.getTime()) -
    Math.max(from.getTime(), HOLIDAYS.from.getTime());
  return Math.max(0, to.getTime() - from.getTime() - Math.max(0, holidays));
}

/** The regions of a Hof; until somebody assigns one, that of its largest Abteilung. */
function regionsOfHof(
  hof: ReportHof,
  abteilungen: readonly ForecastAbteilung[],
): ReportRegionKey[] {
  if (hof.regions.length > 0) return hof.regions;
  const largest = abteilungen
    .filter((abteilung) => abteilung.hofId === hof.id)
    .toSorted((a, b) => b.persons - a.persons)[0];
  return [largest?.region ?? WITHOUT_REGION];
}

/**
 * Builds the report as of `now`.
 *
 * Registrations count per Hof, so the forecast of an Abteilung goes where its Hof does: a Hof of
 * two regions brings both to each of them in full, and to the totals once. The report says so.
 */
export function buildRegionReport(input: RegionReportInput, now: Date = new Date()): RegionReport {
  const { hoefe } = input;
  const registrations = registrationsOf(input.participants, hoefe);
  const dates = weeklyDates(now, registrations);

  const countAt = (date: Date, hofIds?: ReadonlySet<string | undefined>): number =>
    registrations.filter(
      (registration) =>
        registration.periods.some(
          ({ from, until }) => from <= date.getTime() && until > date.getTime(),
        ) &&
        (hofIds === undefined || hofIds.has(registration.hofId)),
    ).length;
  const weeksAgo = (weeks: number): Date => new Date(now.getTime() - weeks * WEEK_MS);

  const allAbteilungen = abteilungenOf(input.forecast, hoefe);
  const abteilungen = abteilungenOf(
    input.forecast.filter((answer) => answer.submittedAt < FORECAST_BASELINE),
    hoefe,
  );

  const surveyByHof = new Map<string, SurveyAnswer>();
  for (const answer of input.survey) {
    const known = surveyByHof.get(answer.hofId);
    if (known === undefined || known.submittedAt < answer.submittedAt) {
      surveyByHof.set(answer.hofId, answer);
    }
  }

  // ── Per Hof ───────────────────────────────────────────────────────────────
  const hofFacts = hoefe.map((hof) => {
    const own = abteilungen.filter((abteilung) => abteilung.hofId === hof.id);
    const ids = new Set([hof.id]);
    const registered = countAt(now, ids);
    return {
      id: hof.id,
      name: hof.name,
      regions: regionsOfHof(hof, allAbteilungen),
      abteilungen: own.length,
      forecast: sum(own.map((abteilung) => abteilung.persons)),
      registered,
      growth: registered - countAt(weeksAgo(GROWTH_WEEKS), ids),
      blocked: registrations.filter(
        (registration) => registration.blocked && registration.hofId === hof.id,
      ).length,
      survey: surveyByHof.get(hof.id),
    };
  });
  const factsById = new Map(hofFacts.map((hof) => [hof.id, hof]));
  const isActive = (hofId: string | undefined): boolean => {
    const hof = hofId === undefined ? undefined : factsById.get(hofId);
    return hof !== undefined && (hof.registered > 0 || hof.survey !== undefined);
  };

  // What the answering Höfe expect of their own forecast is the best guess for the others.
  const answered = hofFacts.filter((hof) => hof.survey?.expected !== undefined && hof.forecast > 0);
  const answeredForecast = sum(answered.map((hof) => hof.forecast));
  const expectationShare =
    answeredForecast === 0
      ? 1
      : Math.min(1, sum(answered.map((hof) => hof.survey?.expected ?? 0)) / answeredForecast);

  // ── Per region ────────────────────────────────────────────────────────────
  const isDeclined = (abteilung: ForecastAbteilung): boolean =>
    abteilung.persons === 0 && !isActive(abteilung.hofId);
  const isIdle = (abteilung: ForecastAbteilung): boolean =>
    abteilung.persons > 0 && !isActive(abteilung.hofId);
  const regionsOfAbteilung = (abteilung: ForecastAbteilung): ReportRegionKey[] =>
    (abteilung.hofId === undefined ? undefined : factsById.get(abteilung.hofId)?.regions) ?? [
      abteilung.region,
    ];

  /** What a set of Höfe and Abteilungen comes to, for a region and for the camp alike. */
  const countsOf = (
    ofHoefe: typeof hofFacts,
    own: readonly ForecastAbteilung[],
  ): Pick<RegionRow, 'abteilungen' | 'active' | 'idle' | 'declined' | 'forecast' | 'expected'> => {
    const idle = own.filter((abteilung) => isIdle(abteilung));
    const declined = own.filter((abteilung) => isDeclined(abteilung)).length;
    const expected = ofHoefe.map((hof) => {
      if (hof.survey?.expected !== undefined) return Math.max(hof.registered, hof.survey.expected);
      return hof.registered > 0 ? Math.max(hof.registered, hof.forecast * expectationShare) : 0;
    });
    return {
      abteilungen: own.length,
      active: own.length - idle.length - declined,
      idle: idle.length,
      declined,
      forecast: sum(own.map((abteilung) => abteilung.persons)),
      expected: sum(expected) + IDLE_SHARE * sum(idle.map((abteilung) => abteilung.persons)),
    };
  };

  const unplaced = countAt(now, new Set([undefined]));
  const regionKeys = [...REGION_KEYS, WITHOUT_REGION] as const;
  const regions = regionKeys.map((key): RegionRow => {
    const inRegion = hofFacts.filter((hof) => hof.regions.includes(key));
    const ids = new Set<string | undefined>(inRegion.map((hof) => hof.id));
    // a registration whose Hof is gone belongs nowhere, and must not go missing in the total
    if (key === WITHOUT_REGION) ids.add(undefined);
    const own = abteilungen.filter((abteilung) => regionsOfAbteilung(abteilung).includes(key));
    const registered = countAt(now, ids);

    const counts = countsOf(inRegion, own);

    return {
      key,
      label: isRegionKey(key) ? REGION_NAMES[key].de : 'Ohne Region',
      ...counts,
      expected: counts.expected + (key === WITHOUT_REGION ? unplaced : 0),
      registered,
      growth: registered - countAt(weeksAgo(GROWTH_WEEKS), ids),
      newThisWeek: registered - countAt(weeksAgo(1), ids),
      blocked: sum(inRegion.map((hof) => hof.blocked)),
      series: dates.map((date) => countAt(date, ids)),
      hoefe: inRegion
        .map(({ survey, ...hof }) => ({
          ...hof,
          surveyed: survey !== undefined,
          expected: survey?.expected,
        }))
        .toSorted((a, b) => b.registered - a.registered || a.name.localeCompare(b.name, 'de')),
      idleAbteilungen: own
        .filter((abteilung) => isIdle(abteilung))
        .map(({ name, persons, hofId }) => ({ name, persons, hofId }))
        .toSorted((a, b) => b.persons - a.persons || a.name.localeCompare(b.name, 'de')),
    };
  });

  const shown = regions
    .filter(
      (region) =>
        region.abteilungen > 0 || region.registered > 0 || region.hoefe.some((hof) => hof.surveyed),
    )
    .toSorted((a, b) => shareOf(b) - shareOf(a));

  const total = countAt(now);
  const newThisWeek = total - countAt(weeksAgo(1));
  const campCounts = countsOf(hofFacts, abteilungen);
  const totals = {
    ...campCounts,
    expected: campCounts.expected + unplaced,
    registered: total,
    growth: total - countAt(weeksAgo(GROWTH_WEEKS)),
    idlePersons: sum(
      abteilungen.filter((abteilung) => isIdle(abteilung)).map((abteilung) => abteilung.persons),
    ),
  };

  // ── Outlook ───────────────────────────────────────────────────────────────
  let outlook: RegionReportOutlook | undefined;
  if (now < REGISTRATION_DEADLINE) {
    const pacePerWeek = Math.max(0, total - countAt(weeksAgo(PACE_WEEKS))) / PACE_WEEKS;
    const cautious = total + (pacePerWeek * openTimeBetween(now, REGISTRATION_DEADLINE)) / WEEK_MS;
    // A good pace near the end overtakes the estimates of November; the scenarios stay in order.
    const realistic = Math.max(cautious, totals.expected);
    const optimistic = Math.max(realistic, totals.forecast * expectationShare);

    // The camp comes to the realistic scenario. What the pace brings on top of the estimates
    // spreads by what the regions have registered; without registrations there is no pace.
    const surplus = realistic - totals.expected;
    if (surplus > 0) {
      for (const region of shown) region.expected += (surplus * region.registered) / total;
    }
    totals.expected = realistic;

    outlook = {
      weeksLeft: (REGISTRATION_DEADLINE.getTime() - now.getTime()) / WEEK_MS,
      pacePerWeek,
      expectationShare,
      cautious,
      realistic,
      optimistic,
    };
  }

  const surveys = hofFacts.flatMap((hof) => (hof.survey === undefined ? [] : [hof.survey]));
  return {
    generatedAt: now,
    points: dates.map((date) => ({ date, total: countAt(date) })),
    total,
    newThisWeek,
    blocked: registrations.filter((registration) => registration.blocked).length,
    collectedNotEntered: sum(
      hofFacts.map((hof) => Math.max(0, (hof.survey?.reported ?? 0) - hof.registered)),
    ),
    regions: shown,
    totals,
    surveyedHoefe: surveys.length,
    hofCount: hoefe.length,
    progress: tally(surveys.map((survey) => survey.progress)),
    parents: tally(surveys.map((survey) => survey.parents)),
    wishes: tally(surveys.flatMap((survey) => survey.wishes)),
    outlook,
  };
}
