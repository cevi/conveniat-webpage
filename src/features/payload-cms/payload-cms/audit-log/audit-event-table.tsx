'use client';

import { auditLogTexts as texts } from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import type { DescribedAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import { toColumn } from '@/features/payload-cms/payload-cms/components/access-overview/access-area-rights';
import type { Locale } from '@/types/types';
import { Pill, Table } from '@payloadcms/ui';
import Link from 'next/link';
import type React from 'react';

const MAX_OPEN_LENGTH = 120;

const Secondary: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-xs text-(--theme-elevation-600)">{children}</div>
);

/** A detail, folded where it is long, like the documents a list showed. */
const DetailLine: React.FC<{ line: string }> = ({ line }) =>
  line.length <= MAX_OPEN_LENGTH ? (
    <span className="break-words">{line}</span>
  ) : (
    <details>
      <summary className="cursor-pointer">{line.slice(0, line.indexOf(':'))}</summary>
      <span className="break-words">{line.slice(line.indexOf(':') + 2)}</span>
    </details>
  );

const Person: React.FC<{ event: DescribedAuditEvent }> = ({ event }) => (
  <>
    {event.person === '' ? <Secondary>–</Secondary> : event.person}
    {event.channel !== '' && <Secondary>{event.channel}</Secondary>}
    {event.roles !== '' && <Secondary>{event.roles}</Secondary>}
  </>
);

const Action: React.FC<{ event: DescribedAuditEvent; locale: Locale }> = ({ event, locale }) => (
  <>
    <span className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{event.action}</span>
      {event.hasFailed && (
        <Pill size="small" pillStyle="error">
          {texts.failed[locale]}
        </Pill>
      )}
    </span>
    {event.summary !== '' && <div>{event.summary}</div>}
    {event.details.map((line) => (
      <Secondary key={line}>
        <DetailLine line={line} />
      </Secondary>
    ))}
  </>
);

const Target: React.FC<{ event: DescribedAuditEvent }> = ({ event }) => (
  <>
    {event.entity}
    {event.target !== '' && (
      <div className="break-words">
        {event.href === undefined ? (
          event.target
        ) : (
          // opening a bill is an entry of its own, so it is not loaded ahead
          <Link href={event.href} prefetch={false}>
            {event.target}
          </Link>
        )}
      </div>
    )}
  </>
);

/** Entries of the audit log, one row each. Used by its page and by the history of a group. */
export const AuditEventTable: React.FC<{
  events: DescribedAuditEvent[];
  locale: Locale;
  /** leaves out what the entries are about, where they are all about the same */
  withoutTarget?: boolean;
}> = ({ events, locale, withoutTarget = false }) => (
  <div className="[&_.table]:mb-0">
    <Table
      data={events.map(({ id }) => ({ id }))}
      columns={[
        toColumn(
          'time',
          texts.time[locale],
          events.map(({ id, time }) => (
            <span key={id} className="whitespace-nowrap tabular-nums">
              {time}
            </span>
          )),
        ),
        toColumn(
          'person',
          texts.person[locale],
          events.map((event) => <Person key={event.id} event={event} />),
        ),
        toColumn(
          'what',
          texts.what[locale],
          events.map((event) => <Action key={event.id} event={event} locale={locale} />),
        ),
        ...(withoutTarget
          ? []
          : [
              toColumn(
                'about',
                texts.about[locale],
                events.map((event) => <Target key={event.id} event={event} />),
              ),
            ]),
      ]}
    />
  </div>
);
