import { auditLogTexts as texts } from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import type { DescribedAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import type { Locale } from '@/types/types';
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

/** Entries of the audit log, one row each. Used by its page and by the history of a group. */
export const AuditEventTable: React.FC<{
  events: DescribedAuditEvent[];
  locale: Locale;
  /** leaves out what the entries are about, where they are all about the same */
  withoutTarget?: boolean;
}> = ({ events, locale, withoutTarget = false }) => (
  <div className="overflow-x-auto">
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="border-0 border-b border-solid border-(--theme-elevation-150) text-left">
          <th className="py-2 pr-6 font-semibold">{texts.time[locale]}</th>
          <th className="py-2 pr-6 font-semibold">{texts.person[locale]}</th>
          <th className="py-2 pr-6 font-semibold">{texts.what[locale]}</th>
          {!withoutTarget && <th className="py-2 font-semibold">{texts.about[locale]}</th>}
        </tr>
      </thead>
      <tbody>
        {events.map((event) => (
          <tr
            key={event.id}
            className="border-0 border-b border-solid border-(--theme-elevation-100) align-top"
          >
            <td className="py-2 pr-6 whitespace-nowrap tabular-nums">{event.time}</td>
            <td className="py-2 pr-6">
              {event.person}
              {event.channel !== '' && <Secondary>{event.channel}</Secondary>}
              {event.roles !== '' && <Secondary>{event.roles}</Secondary>}
            </td>
            <td className="py-2 pr-6">
              <span className="font-semibold">{event.action}</span>
              {event.hasFailed && (
                <span className="text-(--theme-error-600)"> ({texts.failed[locale]})</span>
              )}
              {event.summary !== '' && <div>{event.summary}</div>}
              {event.details.map((line) => (
                <Secondary key={line}>
                  <DetailLine line={line} />
                </Secondary>
              ))}
            </td>
            {!withoutTarget && (
              <td className="py-2">
                {event.entity}
                {event.target !== '' && (
                  <div>
                    {event.href === undefined ? (
                      event.target
                    ) : (
                      // opening a bill is an entry of its own, so it is not loaded ahead
                      <Link
                        href={event.href}
                        prefetch={false}
                        className="underline underline-offset-2"
                      >
                        {event.target}
                      </Link>
                    )}
                  </div>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
