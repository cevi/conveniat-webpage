import { findAuditEvents } from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import { auditLogTexts as texts } from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import {
  describeAuditEvent,
  toProtocolEntry,
} from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import { ProtocolTable } from '@/features/payload-cms/payload-cms/components/protocol/protocol-table';
import type { AdminEntity } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale } from '@/types/types';
import Link from 'next/link';
import type React from 'react';

const SHOWN_ENTRIES = 10;

/** Who gave a Cevi.DB group rights or took them away, the latest first. */
export const AccessGrantHistory = async ({
  groupId,
  adminRoute,
  entities,
  locale,
}: {
  groupId: number;
  adminRoute: string;
  entities: AdminEntity[];
  locale: Locale;
}): Promise<React.ReactElement | undefined> => {
  const events = await findAuditEvents(
    { entity: 'collections/access-grants', targetId: String(groupId) },
    SHOWN_ENTRIES + 1,
  );
  if (events.length === 0) return undefined;
  const context = {
    entities,
    userNames: new Map<string, string>(),
    loginAddresses: new Map<string, string>(),
    adminRoute,
    locale,
  };
  return (
    <section className="rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) px-5 py-4 shadow-sm">
      <h3 className="mt-0 mb-2 text-base font-semibold">{texts.history[locale]}</h3>
      <ProtocolTable
        entries={events
          .slice(0, SHOWN_ENTRIES)
          .map((event) => toProtocolEntry(describeAuditEvent(event, context)))}
        locale={locale}
        withoutTarget
      />
      {events.length > SHOWN_ENTRIES && (
        <p className="mt-2 mb-0 text-sm">
          <Link href={`${adminRoute}/audit-log?area=access&target=${groupId}`} prefetch={false}>
            {texts.wholeHistory[locale]}
          </Link>
        </p>
      )}
    </section>
  );
};
