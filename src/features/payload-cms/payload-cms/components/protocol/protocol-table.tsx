'use client';

import { toColumn } from '@/features/payload-cms/payload-cms/components/access-overview/access-area-rights';
import { protocolTexts as texts } from '@/features/payload-cms/payload-cms/components/protocol/protocol-texts';
import type { Locale } from '@/types/types';
import { Pill, Table } from '@payloadcms/ui';
import { ExternalLinkIcon } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

const MAX_OPEN_LENGTH = 120;

/** An entry in words. */
export interface ProtocolEntry {
  id: string;
  time: string;
  person: string;
  /** what the person acted as, or how they came in, a line each */
  personDetails: string[];
  action: string;
  hasFailed?: boolean;
  /** what exactly, in one line */
  summary: string;
  /** the rest, a line each, as `label: text` */
  details: string[];
  /** the kind of thing the entry is about, or where that thing is */
  entity: string;
  target: string;
  href?: string;
  /** the link leaves the admin panel */
  opensNewTab?: boolean;
}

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

const Person: React.FC<{ entry: ProtocolEntry }> = ({ entry }) => (
  <>
    {entry.person === '' ? <Secondary>–</Secondary> : entry.person}
    {entry.personDetails.map((line) => (
      <Secondary key={line}>{line}</Secondary>
    ))}
  </>
);

const Action: React.FC<{ entry: ProtocolEntry; locale: Locale }> = ({ entry, locale }) => (
  <>
    <span className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{entry.action}</span>
      {entry.hasFailed === true && (
        <Pill size="small" pillStyle="error">
          {texts.failed[locale]}
        </Pill>
      )}
    </span>
    {entry.summary !== '' && <div>{entry.summary}</div>}
    {entry.details.map((line) => (
      <Secondary key={line}>
        <DetailLine line={line} />
      </Secondary>
    ))}
  </>
);

const Target: React.FC<{ entry: ProtocolEntry }> = ({ entry }) => (
  <>
    {entry.entity}
    {entry.target !== '' && (
      <div className="break-words">
        {entry.href === undefined && entry.target}
        {entry.href !== undefined && entry.opensNewTab === true && (
          <a href={entry.href} target="_blank" rel="noreferrer">
            {entry.target} <ExternalLinkIcon className="inline size-3.5" aria-hidden />
          </a>
        )}
        {entry.href !== undefined && entry.opensNewTab !== true && (
          // opening a bill is an entry of its own, so it is not loaded ahead
          <Link href={entry.href} prefetch={false}>
            {entry.target}
          </Link>
        )}
      </div>
    )}
  </>
);

/** Entries of a protocol, one row each. Used by its page and by the history of a group. */
export const ProtocolTable: React.FC<{
  entries: ProtocolEntry[];
  locale: Locale;
  /** leaves out what the entries are about, where they are all about the same */
  withoutTarget?: boolean;
}> = ({ entries, locale, withoutTarget = false }) => (
  <div className="[&_.table]:mb-0">
    <Table
      data={entries.map(({ id }) => ({ id }))}
      columns={[
        toColumn(
          'time',
          texts.time[locale],
          entries.map(({ id, time }) => (
            <span key={id} className="whitespace-nowrap tabular-nums">
              {time}
            </span>
          )),
        ),
        toColumn(
          'person',
          texts.person[locale],
          entries.map((entry) => <Person key={entry.id} entry={entry} />),
        ),
        toColumn(
          'what',
          texts.what[locale],
          entries.map((entry) => <Action key={entry.id} entry={entry} locale={locale} />),
        ),
        ...(withoutTarget
          ? []
          : [
              toColumn(
                'about',
                texts.about[locale],
                entries.map((entry) => <Target key={entry.id} entry={entry} />),
              ),
            ]),
      ]}
    />
  </div>
);
