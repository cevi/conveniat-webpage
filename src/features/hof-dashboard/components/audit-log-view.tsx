'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import { Card } from '@/components/ui/card';
import type { AuditChange, AuditEvent } from '@/features/hof-dashboard/api/audit-log';
import { ListSkeleton } from '@/features/hof-dashboard/components/dashboard-skeleton';
import { SECONDARY_BUTTON_CLASS } from '@/features/hof-dashboard/components/dashboard-ui';
import { RetryMessage } from '@/features/hof-dashboard/components/retry-message';
import { HOF_ENTRY_STATUS_LABELS } from '@/features/hof-dashboard/constants';
import {
  formatDate,
  formatDateTime,
  formatTime,
  translate,
  type TextKey,
} from '@/features/hof-dashboard/texts';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import type React from 'react';
import { useState } from 'react';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

const PAGE = 100;

/** The most the server returns; an older event is found by the search. */
const MAX_SHOWN = 2000;

const ACTION_TITLE: Record<Exclude<AuditEvent['action'], 'reviewed'>, TextKey> = {
  submitted: 'handedIn',
  withdrawn: 'logWithdrawn',
  answersChanged: 'logAnswersChanged',
  formChanged: 'logFormChanged',
  settingsChanged: 'logSettingsChanged',
  exported: 'logExported',
};

/** What a code of the log is called; one of a field added later shows as it is. */
const FIELD_LABEL: Partial<Record<string, TextKey>> = {
  submittedAt: 'handedIn',
  submittedBy: 'logSubmittedBy',
  hof: 'hof',
  excludedFromReport: 'logExcluded',
  area: 'logArea',
  deadline: 'logDeadline',
  date: 'logDeadline',
  title: 'logTitle',
  label: 'logTitle',
  description: 'logDescription',
  summary: 'logDescription',
  body: 'logText',
  icon: 'logIcon',
  document: 'logDocument',
  documents: 'tabDocuments',
  order: 'logOrder',
  position: 'logOrder',
  entries: 'logEntries',
  closesAtDeadline: 'logCloses',
  titleField: 'logTitleField',
  onlyHofAdministrators: 'logOnlyAvp',
  publishApprovedFiles: 'logPublicFiles',
  published: 'logPublished',
  questions: 'logQuestions',
  deleted: 'logDeleted',
  areas: 'logAreas',
  deadlines: 'logDeadlines',
  infos: 'infos',
};

const fieldLabel = (code: string, locale: Locale): string => {
  const key = FIELD_LABEL[code];
  return key === undefined ? code : translate(key, locale);
};

/** The name of what changed: a question, or a list of the settings with its row and field. */
const changeLabel = ({ field, label }: AuditChange, locale: Locale): string => {
  if (field === 'answer') return label ?? '';
  const [list = '', key] = field.split('.');
  if (key === undefined) return fieldLabel(list, locale);
  if (list === 'form') return fieldLabel(key, locale);
  return [fieldLabel(list, locale), label, fieldLabel(key, locale)]
    .filter((part) => part !== undefined)
    .join(' · ');
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T/;

/** A stored value as it is read. */
const valueText = (
  field: string,
  value: string | undefined,
  locale: Locale,
): string | undefined => {
  if (value === undefined) return undefined;
  if (value === 'true' || value === 'false') {
    return translate(value === 'true' ? 'logYes' : 'logNo', locale);
  }
  if (!ISO_DATE.test(value)) return value;
  // a deadline is a day, stored at some hour of it
  return /(deadline|date)$/.test(field) ? formatDate(value, locale) : formatDateTime(value, locale);
};

const ChangeLine: React.FC<{ change: AuditChange; locale: Locale }> = ({ change, locale }) => {
  const from = valueText(change.field, change.from, locale);
  const to = valueText(change.field, change.to, locale);
  return (
    <p className="text-sm break-words text-green-800">
      <span className="text-green-700">{changeLabel(change, locale)}</span>
      {from === undefined && to === undefined && ` ${translate('logEdited', locale)}`}
      {from !== undefined && (
        <>
          {': '}
          <s className="text-green-500">{from}</s>
        </>
      )}
      {to !== undefined && (
        <>
          {from === undefined ? ': ' : ' → '}
          {to}
        </>
      )}
    </p>
  );
};

const finalKey = (final: boolean, alone: boolean): TextKey => {
  if (!final) return 'finalLifted';
  return alone ? 'markedFinal' : 'finalShort';
};

/** What was done, in a word: for an answer of the Ressort what it set. */
const titleOf = ({ action, status, final, comment }: AuditEvent, locale: Locale): string => {
  if (action !== 'reviewed') return translate(ACTION_TITLE[action], locale);
  const parts = [
    ...(status === undefined ? [] : [HOF_ENTRY_STATUS_LABELS[status][locale]]),
    ...(final === undefined ? [] : [translate(finalKey(final, status === undefined), locale)]),
  ];
  if (parts.length > 0) return parts.join(' · ');
  return translate(comment === '' ? 'commentRemoved' : 'commentStep', locale);
};

const EventRow: React.FC<{
  event: AuditEvent;
  showHof: boolean;
  onOpen: () => void;
  locale: Locale;
}> = ({ event, showHof, onOpen, locale }) => {
  const { hof, form, by, comment, changes } = event;
  const subject = [form?.title, showHof ? hof?.name : undefined]
    .filter((part) => part !== undefined && part !== '')
    .join(' · ');
  return (
    <li className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 px-4 py-3">
      <time dateTime={event.at} className="pt-0.5 text-sm text-green-700 tabular-nums">
        {formatTime(event.at, locale)}
      </time>
      <div className="min-w-0 space-y-1">
        <div className="gap-x-4 @xl:flex @xl:items-baseline @xl:justify-between">
          <p className="text-base font-semibold text-green-900">{titleOf(event, locale)}</p>
          <p className="text-sm text-green-700">
            {by === '' ? translate('logNobody', locale) : by}
          </p>
        </div>
        {subject !== '' &&
          (hof === undefined || form === undefined ? (
            <p className="text-sm text-green-700">{subject}</p>
          ) : (
            <button
              type="button"
              className="-my-1 min-h-11 cursor-pointer text-left text-sm text-green-700 underline underline-offset-2 hover:text-green-900 focus-visible:outline-2 focus-visible:outline-green-600 @min-[900px]/dashboard:pointer-fine:min-h-[28px]"
              onClick={onOpen}
            >
              {subject}
            </button>
          ))}
        {changes.map((change, index) => (
          <ChangeLine key={index} change={change} locale={locale} />
        ))}
        {comment !== undefined && comment !== '' && (
          <p className="bg-quiet rounded-lg px-3 py-2 text-sm whitespace-pre-line text-green-800">
            «{comment}»
          </p>
        )}
      </div>
    </li>
  );
};

/** Who did what when, day by day, of every Hof for the Ressort, or of one. */
export const AuditLogView: React.FC<{
  hofId?: string;
  onOpen: (event: AuditEvent) => void;
  locale: Locale;
}> = ({ hofId, onOpen, locale }) => {
  const trpc = useTRPC();
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const settledSearch = useDebouncedValue(search, 300);
  const log = useQuery(
    trpc.hofDashboard.getAuditLogList.queryOptions(
      { locale, search: settledSearch, limit, ...(hofId === undefined ? {} : { hofId }) },
      {
        staleTime: 10_000,
        refetchOnMount: true,
        refetchOnWindowFocus: true,
        placeholderData: keepPreviousData,
        meta: { persist: false },
      },
    ),
  );
  if (log.isLoading) return <ListSkeleton locale={locale} />;
  if (log.data === undefined) {
    return <RetryMessage locale={locale} onRetry={() => void log.refetch()} />;
  }
  const { events, total } = log.data;
  const days = [...Map.groupBy(events, ({ at }) => formatDate(at, locale))];

  return (
    <div className="@container max-w-3xl space-y-6">
      <AppSearchBar
        placeholder={translate(hofId === undefined ? 'logSearch' : 'logSearchOfHof', locale)}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onClear={() => setSearch('')}
        className="max-w-96"
      />
      {events.length === 0 && (
        <p role="status" className="text-base text-green-700">
          {translate(search === '' ? 'logEmpty' : 'logNoMatch', locale)}
        </p>
      )}
      {days.map(([day, ofDay]) => (
        <section key={day} aria-label={day} className="space-y-2">
          <h3 className="text-base font-semibold text-green-900 tabular-nums">{day}</h3>
          <Card as="ul" divided>
            {ofDay.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                showHof={hofId === undefined}
                onOpen={() => onOpen(event)}
                locale={locale}
              />
            ))}
          </Card>
        </section>
      ))}
      {events.length < total && (
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={log.isFetching || limit >= MAX_SHOWN}
          onClick={() => setLimit(Math.min(limit + PAGE, MAX_SHOWN))}
        >
          {translate('logMore', locale, { n: total - events.length })}
        </button>
      )}
    </div>
  );
};
