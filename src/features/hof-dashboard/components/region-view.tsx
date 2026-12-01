'use client';

import { REGION_NAMES } from '@/config/regions';
import type {
  RegionHof,
  RegionOverview,
  RegionSummary,
} from '@/features/hof-dashboard/api/region-overview';
import {
  FormMark,
  LABEL_CLASS,
  Panel,
  SECONDARY_BUTTON_CLASS,
  SectionHeading,
  StateMark,
  standingOf,
} from '@/features/hof-dashboard/components/dashboard-ui';
import { RegistrationChart } from '@/features/hof-dashboard/components/registration-chart';
import { HOF_ENTRY_STATUS_LABELS } from '@/features/hof-dashboard/constants';
import {
  formatCountdown,
  formatDate,
  formatDateTime,
  formatDay,
  formatNumber,
  translate,
  type TextKey,
} from '@/features/hof-dashboard/texts';
import { isOpen } from '@/features/hof-dashboard/utils/submission-progress';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronDown, Mail } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

/** The next form of a Hof that is due within two weeks or overdue. */
const urgentForm = (hof: RegionHof): RegionHof['forms'][number] | undefined =>
  hof.forms
    .filter(({ progress }) => progress.state === 'dueSoon' || progress.state === 'overdue')
    .toSorted((a, b) => (a.progress.daysLeft ?? 0) - (b.progress.daysLeft ?? 0))[0];

/** Soonest due first, what is handed in and what has no date last. */
const byDeadline = (forms: readonly RegionHof['forms'][number][]): RegionHof['forms'] =>
  forms.toSorted(
    (a, b) =>
      Number(a.progress.state === 'done') - Number(b.progress.state === 'done') ||
      (a.progress.deadline ?? '9999').localeCompare(b.progress.deadline ?? '9999'),
  );

interface Filter {
  id: string;
  label: TextKey;
  matches: (hof: RegionHof) => boolean;
}

const FILTERS: Filter[] = [
  { id: 'all', label: 'allHoefe', matches: () => true },
  {
    id: 'noRegistration',
    label: 'filterNoRegistration',
    matches: (hof) => hof.registration?.registered === 0,
  },
  {
    id: 'noSurvey',
    label: 'filterNoSurvey',
    matches: (hof) => hof.registration?.surveyed === false,
  },
  { id: 'dueSoon', label: 'filterDueSoon', matches: (hof) => urgentForm(hof) !== undefined },
  { id: 'shared', label: 'filterShared', matches: (hof) => hof.alsoIn.length > 0 },
];

const formatShare = (share: number, locale: Locale): string =>
  // a no-break space, as the camp writes it
  `${formatNumber(Math.round(share * 100), locale)}\u00A0%`;

const mailto = (hof: RegionHof): string =>
  `mailto:${hof.contacts.map(({ email }) => email).join(',')}`;

const Kpi: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <div className="flex flex-col-reverse justify-end px-5 py-4 @xl:px-6">
    <dt className="text-sm text-green-700">{label}</dt>
    <dd className="font-heading text-heading text-2xl font-extrabold tabular-nums">{value}</dd>
  </div>
);

const SummaryPanel: React.FC<{
  summary: RegionSummary;
  hoefe: RegionHof[];
  generatedAt: string;
  locale: Locale;
}> = ({ summary, hoefe, generatedAt, locale }) => {
  const registered = formatNumber(summary.registered, locale);
  const withRegistration = hoefe.filter((hof) => hof.registration !== undefined);
  return (
    <Panel className="p-0 @xl:p-0">
      <div className="space-y-2 p-5 @xl:px-6">
        <SectionHeading className="text-xl">
          {translate('registrationStatus', locale)}
        </SectionHeading>
        <p className="text-base text-green-900">
          <strong className="font-semibold">
            {summary.forecast === 0
              ? translate('regionRegisteredNoForecast', locale, { registered })
              : translate('regionRegistered', locale, {
                  registered,
                  forecast: formatNumber(summary.forecast, locale),
                  share: formatShare(summary.registered / summary.forecast, locale),
                })}
          </strong>{' '}
          {summary.campShare !== undefined &&
            translate('regionCampShare', locale, {
              share: formatShare(summary.campShare, locale),
            })}{' '}
          {withRegistration.length > 0 &&
            translate('regionHoefeWithout', locale, {
              total: withRegistration.length,
              none: withRegistration.filter((hof) => hof.registration?.registered === 0).length,
              open: withRegistration.filter((hof) => hof.registration?.surveyed === false).length,
            })}
        </p>
        <p className="text-sm text-green-700">
          {translate('regionAsOf', locale, { date: formatDateTime(generatedAt, locale) })}
        </p>
      </div>
      <dl className="border-line divide-line grid grid-cols-2 border-t @3xl:grid-cols-4 @3xl:divide-x">
        <Kpi
          value={registered}
          label={
            summary.blocked > 0
              ? translate('kpiRegisteredBlocked', locale, { n: summary.blocked })
              : translate('kpiRegistered', locale)
          }
        />
        <Kpi
          value={`${summary.newThisWeek > 0 ? '+' : ''}${formatNumber(summary.newThisWeek, locale)}`}
          label={translate('kpiNewThisWeek', locale)}
        />
        {summary.expected !== undefined && (
          <Kpi
            value={`~${formatNumber(Math.round(summary.expected / 10) * 10, locale)}`}
            label={translate('kpiExpected', locale, {
              date: formatDate(summary.deadline, locale),
            })}
          />
        )}
        {summary.weeksLeft !== undefined && (
          <Kpi
            value={formatNumber(Math.round(summary.weeksLeft), locale)}
            label={translate('kpiWeeksLeft', locale)}
          />
        )}
      </dl>
      {summary.points.length > 1 && (
        <div className="border-line space-y-4 border-t p-5 @xl:px-6">
          <h4 className={LABEL_CLASS}>{translate('registrationChart', locale)}</h4>
          <RegistrationChart points={summary.points} locale={locale} />
        </div>
      )}
    </Panel>
  );
};

/** What the region manager can do something about: the Höfe where nothing has happened yet. */
const FollowUpPanel: React.FC<{
  summary: RegionSummary;
  hoefe: RegionHof[];
  locale: Locale;
}> = ({ summary, hoefe, locale }) => (
  <Panel className="p-0 @xl:p-0">
    <div className="space-y-1 p-5 @xl:px-6">
      <SectionHeading className="text-xl">{translate('followUps', locale)}</SectionHeading>
      <p className="text-sm text-green-700">{translate('followUpsHint', locale)}</p>
    </div>
    <ul className="divide-line border-line divide-y border-t">
      {summary.followUps.map(({ name, persons, hofId }) => {
        const hof = hoefe.find((candidate) => candidate.id === hofId);
        const urgent = hof === undefined ? undefined : urgentForm(hof);
        const facts = [
          persons === 0
            ? translate('noForecast', locale)
            : translate('forecastPersons', locale, { n: formatNumber(persons, locale) }),
          ...(hof === undefined ? [translate('abteilungWithoutHof', locale)] : []),
          ...(hof?.alsoIn ?? []).map((region) =>
            translate('alsoInRegion', locale, { region: REGION_NAMES[region][locale] }),
          ),
          ...(urgent?.progress.daysLeft === undefined
            ? []
            : [
                translate('dueNext', locale, {
                  form: urgent.title,
                  when: formatCountdown(urgent.progress.daysLeft, locale),
                }),
              ]),
        ];
        return (
          <li
            key={hofId ?? name}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 @xl:px-6"
          >
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-base font-semibold text-green-900">{name}</p>
              <p className="text-sm text-green-700">{facts.join(' · ')}</p>
            </div>
            {hof !== undefined && hof.contacts.length > 0 && (
              <a
                href={mailto(hof)}
                className={SECONDARY_BUTTON_CLASS}
                aria-label={translate('writeAvpOf', locale, { hof: name })}
              >
                <Mail aria-hidden />
                {translate('writeAvp', locale)}
              </a>
            )}
            {hof?.contacts.length === 0 && (
              <span className="text-sm text-green-500">{translate('noAvp', locale)}</span>
            )}
          </li>
        );
      })}
    </ul>
  </Panel>
);

/**
 * The table's columns where it has the room; a narrow screen stacks each Hof. Without a
 * Teilnahmeprognose there is nothing to say about the registrations.
 */
const rowGrid = (registrations: boolean): string =>
  cn(
    '@3xl:grid @3xl:items-center @3xl:gap-x-6',
    registrations
      ? '@3xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(9.5rem,0.9fr)_minmax(11.5rem,1fr)_1.25rem]'
      : '@3xl:grid-cols-[minmax(10rem,1.4fr)_minmax(0,1.2fr)_1.25rem]',
  );

const ColumnLabel: React.FC<{ text: TextKey; locale: Locale }> = ({ text, locale }) => (
  <span className={cn(LABEL_CLASS, 'mb-1 block @3xl:sr-only')}>{translate(text, locale)}</span>
);

const RegistrationCell: React.FC<{ hof: RegionHof; locale: Locale }> = ({ hof, locale }) => {
  const { registration } = hof;
  if (registration === undefined) return <span className="text-green-500">–</span>;
  const { registered, forecast, growth, blocked } = registration;
  const details = [
    ...(growth > 0
      ? [translate('growthInWeeks', locale, { n: formatNumber(growth, locale) })]
      : []),
    ...(blocked > 0
      ? [translate('blockedCount', locale, { n: formatNumber(blocked, locale) })]
      : []),
  ];
  return (
    <span className="block space-y-1.5 tabular-nums">
      <span className="block text-base leading-snug font-semibold text-green-900">
        {forecast === 0
          ? `${formatNumber(registered, locale)}, ${translate('noForecast', locale)}`
          : translate('registeredOf', locale, {
              registered: formatNumber(registered, locale),
              forecast: formatNumber(forecast, locale),
            })}
      </span>
      <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-gray-100">
        <span
          className="bg-conveniat-green block h-full rounded-full"
          style={{
            width: `${forecast === 0 ? 0 : Math.min(100, (registered / forecast) * 100)}%`,
          }}
        />
      </span>
      {details.length > 0 && (
        <span className="block text-sm text-green-700">{details.join(' · ')}</span>
      )}
    </span>
  );
};

const SurveyCell: React.FC<{ hof: RegionHof; locale: Locale }> = ({ hof, locale }) => {
  const { registration } = hof;
  if (registration === undefined) return <span className="text-green-500">–</span>;
  let label = translate('surveyOpen', locale);
  if (registration.surveyed) {
    label =
      registration.expected === undefined
        ? translate('surveyDone', locale)
        : translate('hofExpects', locale, { n: formatNumber(registration.expected, locale) });
  }
  return (
    <span className="inline-flex items-center gap-2 text-sm text-green-800">
      <StateMark state={registration.surveyed ? 'accepted' : 'missing'} />
      {label}
    </span>
  );
};

const HofRow: React.FC<{ hof: RegionHof; registrations: boolean; locale: Locale }> = ({
  hof,
  registrations,
  locale,
}) => {
  const [open, setOpen] = useState(false);
  const done = hof.forms.filter(({ state }) => state !== 'missing').length;
  const urgent = urgentForm(hof);
  const detailsId = `region-hof-${hof.id}`;
  return (
    <li>
      <div
        className={cn(
          'relative space-y-3 px-5 py-4 transition hover:bg-gray-50 @xl:px-6 @3xl:space-y-0',
          rowGrid(registrations),
        )}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={detailsId}
              className="cursor-pointer text-left text-base font-semibold text-green-900 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-green-600"
              onClick={() => setOpen(!open)}
            >
              {hof.name}
            </button>
            {hof.alsoIn.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-1">
                {hof.alsoIn.map((region) => (
                  <span
                    key={region}
                    className="bg-chip rounded-md px-2 py-0.5 text-xs font-semibold text-green-800"
                  >
                    {translate('alsoInRegion', locale, { region: REGION_NAMES[region][locale] })}
                  </span>
                ))}
              </p>
            )}
          </div>
          <ChevronDown
            aria-hidden
            className={cn('h-5 w-5 shrink-0 text-green-500 @3xl:hidden', open && 'rotate-180')}
          />
        </div>
        {registrations && (
          <>
            <div className="min-w-0">
              <ColumnLabel text="registrations" locale={locale} />
              <RegistrationCell hof={hof} locale={locale} />
            </div>
            <div className="min-w-0">
              <ColumnLabel text="survey" locale={locale} />
              <SurveyCell hof={hof} locale={locale} />
            </div>
          </>
        )}
        <div className="min-w-0 space-y-1.5">
          <ColumnLabel text="submissionsColumn" locale={locale} />
          <span
            role="img"
            aria-label={translate('progressCount', locale, { done, total: hof.forms.length })}
            className="flex flex-wrap gap-0.5"
          >
            {byDeadline(hof.forms).map(({ id, progress }) => (
              <FormMark key={id} progress={progress} />
            ))}
          </span>
          <p className="text-sm text-green-700 tabular-nums">
            {translate('progressShort', locale, { done, total: hof.forms.length })}
          </p>
          {urgent?.progress.daysLeft !== undefined && (
            <p
              className={cn(
                'text-xs font-semibold',
                urgent.progress.state === 'overdue' ? 'text-danger-text' : 'text-amber-800',
              )}
            >
              {translate('dueNext', locale, {
                form: urgent.title,
                when: formatCountdown(urgent.progress.daysLeft, locale),
              })}
            </p>
          )}
        </div>
        <ChevronDown
          aria-hidden
          className={cn('hidden h-5 w-5 text-green-500 @3xl:block', open && 'rotate-180')}
        />
      </div>
      <div
        id={detailsId}
        hidden={!open}
        className="bg-page border-line space-y-3 border-t px-5 py-4 @xl:px-6"
      >
        <p className="text-sm text-green-700">
          <span className="font-semibold">{translate('responsibleShort', locale)}: </span>
          {hof.contacts.length === 0
            ? translate('noAvp', locale)
            : hof.contacts.map(({ name, email }, index) => (
                <span key={email}>
                  {index > 0 && ', '}
                  <a
                    href={`mailto:${email}`}
                    className="text-conveniat-green inline-flex min-h-11 items-center underline underline-offset-2"
                  >
                    {name ?? email}
                  </a>
                </span>
              ))}
        </p>
        <ul className="divide-line divide-y">
          {byDeadline(hof.forms).map((form) => {
            const { deadline, daysLeft, state } = form.progress;
            const due =
              deadline === undefined || daysLeft === undefined || !isOpen(form.progress)
                ? undefined
                : `${formatDay(deadline, locale, 'long')} · ${formatCountdown(daysLeft, locale)}`;
            return (
              <li key={form.id} className="flex items-center gap-3 py-2">
                <FormMark progress={form.progress} />
                <span className="min-w-0 flex-1 gap-x-4 @3xl:flex @3xl:items-baseline">
                  <span className="block flex-1 text-base leading-snug text-green-900">
                    {form.title}
                  </span>
                  <span
                    className={cn(
                      'block text-sm',
                      state === 'overdue' ? 'text-danger-text' : 'text-green-700',
                    )}
                  >
                    {[standingOf(form.progress, locale), due]
                      .filter((part) => part !== undefined)
                      .join(' · ') || form.area}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
};

/**
 * One region for its managers, read only: how far the registration is, who needs a call, and
 * where each Hof stands. Nothing here opens a Hof's dashboard or what it handed in.
 */
export const RegionView: React.FC<{ region: RegionOverview; locale: Locale }> = ({
  region,
  locale,
}) => {
  const [filterId, setFilterId] = useState('all');
  const { hoefe, summary } = region;
  const registrations = hoefe.some((hof) => hof.registration !== undefined);
  const matches = FILTERS.find(({ id }) => id === filterId)?.matches ?? ((): boolean => true);
  return (
    <div className="space-y-6">
      {summary !== undefined && (
        <>
          <SummaryPanel
            summary={summary}
            hoefe={hoefe}
            generatedAt={region.generatedAt}
            locale={locale}
          />
          {summary.followUps.length > 0 && (
            <FollowUpPanel summary={summary} hoefe={hoefe} locale={locale} />
          )}
        </>
      )}
      <Panel className="p-0 @xl:p-0">
        <div className="space-y-4 p-5 @xl:px-6">
          <SectionHeading className="text-xl">{translate('regionHoefe', locale)}</SectionHeading>
          <div
            role="group"
            aria-label={translate('filters', locale)}
            className="flex flex-wrap gap-2"
          >
            {FILTERS.map(({ id, label, matches: matchesFilter }) => {
              const count = hoefe.filter((hof) => matchesFilter(hof)).length;
              // a filter nobody matches only takes room, unless it is the chosen one
              if (count === 0 && id !== 'all' && id !== filterId) return;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filterId === id}
                  className={cn(
                    'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition',
                    filterId === id
                      ? 'bg-conveniat-green border-conveniat-green text-white'
                      : 'border-line bg-white text-green-800 hover:bg-gray-50',
                  )}
                  onClick={() => setFilterId(id)}
                >
                  {translate(label, locale)}
                  <span className="font-normal tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div
          aria-hidden
          className={cn(
            'border-line bg-page hidden border-t px-6 py-3',
            LABEL_CLASS,
            rowGrid(registrations),
          )}
        >
          <span>{translate('hof', locale)}</span>
          {registrations && (
            <>
              <span>{translate('registrations', locale)}</span>
              <span>{translate('survey', locale)}</span>
            </>
          )}
          <span>{translate('submissionsColumn', locale)}</span>
          <span />
        </div>
        {hoefe.length === 0 ? (
          <p className="border-line border-t px-5 py-6 text-base text-green-700 @xl:px-6">
            {translate('noRegionHoefe', locale)}
          </p>
        ) : (
          <ul className="divide-line border-line divide-y border-t">
            {hoefe
              .filter((hof) => matches(hof))
              .map((hof) => (
                <HofRow key={hof.id} hof={hof} registrations={registrations} locale={locale} />
              ))}
          </ul>
        )}
        <ul className="border-line flex flex-wrap gap-x-5 gap-y-1 border-t px-5 py-3 text-sm text-green-700 @xl:px-6">
          {(
            [
              ['accepted', HOF_ENTRY_STATUS_LABELS.accepted[locale]],
              ['waiting', HOF_ENTRY_STATUS_LABELS.submitted[locale]],
              ['revision', HOF_ENTRY_STATUS_LABELS.revisionRequired[locale]],
              ['missing', translate('legendMissing', locale)],
            ] as const
          ).map(([state, label]) => (
            <li key={state} className="flex items-center gap-2">
              <StateMark state={state} />
              {label}
            </li>
          ))}
        </ul>
      </Panel>
      {hoefe.some((hof) => hof.alsoIn.length > 0) && (
        <p className="text-sm text-green-700">{translate('sharedHofNote', locale)}</p>
      )}
    </div>
  );
};
