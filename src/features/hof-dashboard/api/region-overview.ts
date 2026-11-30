import type { RegionKey } from '@/config/regions';
import { getHofDashboardAreas } from '@/features/hof-dashboard/api/hof-dashboard-areas';
import {
  findDashboardForms,
  idOf,
  sortDashboardForms,
  syncedContactsOf,
  type HofContact,
} from '@/features/hof-dashboard/api/hof-dashboard-data';
import {
  findOverviewSubmissions,
  formStanding,
  type HofFormState,
} from '@/features/hof-dashboard/api/hof-overview';
import type { SubmissionProgress } from '@/features/hof-dashboard/utils/submission-progress';
import { findRegionReport } from '@/features/payload-cms/payload-cms/region-report/find-region-report';
import {
  REGISTRATION_DEADLINE,
  type ReportParticipant,
} from '@/features/payload-cms/payload-cms/region-report/region-report';
import { findHofRegions } from '@/features/payload-cms/payload-cms/utils/find-hof-regions';
import type { Form } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import config from '@payload-config';
import { getPayload } from 'payload';

/** Where a Hof stands with one form, without anything it answered. */
export interface RegionHofForm {
  id: string;
  title: string;
  area: string;
  state: HofFormState;
  progress: SubmissionProgress;
}

/** A Hof as its region manager sees it: how far it is, and whom to ask. */
export interface RegionHof {
  id: string;
  name: string;
  /** The other regions the Hof is in. */
  alsoIn: RegionKey[];
  contacts: HofContact[];
  forms: RegionHofForm[];
  /** Missing on a deployment without a Teilnahmeprognose, like the report of the region. */
  registration:
    | {
        registered: number;
        /** 0 when none of its Abteilungen gave a forecast. */
        forecast: number;
        growth: number;
        blocked: number;
        surveyed: boolean;
        expected: number | undefined;
      }
    | undefined;
}

/** A Hof, or an Abteilung without one, whose registration has not begun. */
export interface RegionFollowUp {
  name: string;
  persons: number;
  /** Missing for an Abteilung no Hof could be matched to. */
  hofId: string | undefined;
}

/** The report by region, cut down to one region. */
export interface RegionSummary {
  registered: number;
  forecast: number;
  newThisWeek: number;
  blocked: number;
  /** How many are realistic by the Anmeldeschluss; missing once it has passed. */
  expected: number | undefined;
  deadline: string;
  weeksLeft: number | undefined;
  /** The whole camp's registrations as a share of its forecast, to compare with. */
  campShare: number | undefined;
  points: { date: string; count: number }[];
  /** Largest forecast first. */
  followUps: RegionFollowUp[];
}

export interface RegionOverview {
  key: RegionKey;
  generatedAt: string;
  summary: RegionSummary | undefined;
  hoefe: RegionHof[];
}

/** The share a region is measured by; undefined without a forecast to measure against. */
const shareOf = (registered: number, forecast: number): number | undefined =>
  forecast === 0 ? undefined : registered / forecast;

/**
 * Where the Höfe of the given regions stand: the registrations against the forecast, as in the
 * weekly report by region, and how far each Hof is with its forms. Only counts, states and the
 * AVP leave here, never an answer, a file or a participant. The caller has checked that the
 * user manages these regions.
 */
export const getRegionOverviews = async (
  regions: readonly RegionKey[],
  locale: Locale,
): Promise<RegionOverview[]> => {
  if (regions.length === 0) return [];
  const payload = await getPayload({ config });
  const now = new Date();

  const [areas, dashboardForms, hoefe, regionsByHof, participants] = await Promise.all([
    getHofDashboardAreas(payload),
    findDashboardForms(payload, locale),
    payload.find({
      collection: 'hoefe',
      // a Hof from before the checkbox has no value
      where: { excludedFromReport: { not_equals: true } },
      sort: 'name',
      depth: 0,
      pagination: false,
      overrideAccess: true,
      select: { name: true, addressManagerEmails: true, addressManagers: true },
    }),
    findHofRegions(payload),
    payload.find({
      collection: 'bill-participants',
      depth: 0,
      pagination: false,
      overrideAccess: true,
      select: {
        eventId: true,
        groupId: true,
        status: true,
        firstSyncDate: true,
        syncHistory: true,
        createdAt: true,
      },
    }),
  ]);
  const areaLabels = new Map(areas.map((area) => [area.id, area.label[locale]]));
  const forms: Form[] = sortDashboardForms(dashboardForms, locale);
  const [submissions, report] = await Promise.all([
    findOverviewSubmissions(
      payload,
      forms,
      hoefe.docs.map((hof) => hof.id),
    ),
    findRegionReport(payload, participants.docs as ReportParticipant[], now),
  ]);

  return regions.map((key): RegionOverview => {
    const row = report?.regions.find((region) => region.key === key);
    const reported = new Map((row?.hoefe ?? []).map((hof) => [hof.id, hof]));
    const regionHoefe = hoefe.docs
      .filter((hof) => regionsByHof.get(hof.id)?.includes(key) === true)
      .map((hof): RegionHof => {
        const ofHof = submissions.filter((submission) => idOf(submission.hof) === hof.id);
        const registration = reported.get(hof.id);
        return {
          id: hof.id,
          name: hof.name,
          alsoIn: (regionsByHof.get(hof.id) ?? []).filter((region) => region !== key),
          contacts: syncedContactsOf(hof),
          forms: forms.map((form) => {
            const { progress, state } = formStanding(form, ofHof, now);
            return {
              id: form.id,
              title: form.hofDashboard?.title ?? form.title,
              area: areaLabels.get(form.hofDashboard?.area ?? '') ?? '',
              state,
              progress,
            };
          }),
          registration:
            registration === undefined
              ? undefined
              : {
                  registered: registration.registered,
                  forecast: registration.forecast,
                  growth: registration.growth,
                  blocked: registration.blocked,
                  surveyed: registration.surveyed,
                  expected: registration.expected,
                },
        };
      })
      .toSorted(
        (a, b) =>
          (b.registration?.registered ?? 0) - (a.registration?.registered ?? 0) ||
          a.name.localeCompare(b.name, 'de'),
      );

    if (report === undefined || row === undefined) {
      return { key, generatedAt: now.toISOString(), summary: undefined, hoefe: regionHoefe };
    }
    const followUps: RegionFollowUp[] = [
      ...row.hoefe
        .filter((hof) => hof.registered === 0 && !hof.surveyed)
        .map((hof) => ({ name: hof.name, persons: hof.forecast, hofId: hof.id })),
      ...row.idleAbteilungen.filter((abteilung) => abteilung.hofId === undefined),
    ].toSorted((a, b) => b.persons - a.persons || a.name.localeCompare(b.name, 'de'));

    return {
      key,
      generatedAt: now.toISOString(),
      summary: {
        registered: row.registered,
        forecast: row.forecast,
        newThisWeek: row.newThisWeek,
        blocked: row.blocked,
        expected: report.outlook === undefined ? undefined : row.expected,
        deadline: REGISTRATION_DEADLINE.toISOString(),
        weeksLeft: report.outlook?.weeksLeft,
        campShare: shareOf(report.totals.registered, report.totals.forecast),
        points: report.points.map(({ date }, index) => ({
          date: date.toISOString(),
          count: row.series[index] ?? 0,
        })),
        followUps,
      },
      hoefe: regionHoefe,
    };
  });
};
