import { isFullAdmin } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { findAuditAddresses } from '@/features/payload-cms/payload-cms/audit-log/audit-addresses';
import {
  AUDIT_ACTIONS,
  AUDIT_AREAS,
  AUDIT_LOG_ENTITY,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  findAuditEvents,
  findTargetUserNames,
  parseAuditLogFilters,
  toAuditEventWhere,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import {
  actionLabels,
  areaLabels,
  auditLogTexts as texts,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import {
  describeAuditEvent,
  toProtocolEntry,
} from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import { isFirstRead } from '@/features/payload-cms/payload-cms/audit-log/first-read';
import {
  auditActorOf,
  recordAuditEventIfPossible,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import {
  PROTOCOL_PAGE_SIZE,
  ProtocolPage,
} from '@/features/payload-cms/payload-cms/components/protocol/protocol-page';
import {
  getAdminLocale,
  listAdminEntities,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps, PayloadRequest } from 'payload';
import { stringify } from 'qs-esm';
import type React from 'react';

const recordOpening = async (request: PayloadRequest): Promise<void> => {
  if (request.headers.get('next-router-prefetch') !== null) return;
  const actor = auditActorOf(request);
  if (!(await isFirstRead(actor.actorId, AUDIT_LOG_ENTITY))) return;
  await recordAuditEventIfPossible({
    ...actor,
    area: 'log',
    action: 'opened',
    entity: AUDIT_LOG_ENTITY,
  });
};

/**
 * Admin view at `/admin/audit-log`: the audit log, newest first. Read only; the table refuses
 * every change. Only full admins may open it; everyone else is sent back to the dashboard.
 */
export default async function AuditLogView(
  viewProperties: AdminViewServerProps,
): Promise<React.ReactElement> {
  const { initPageResult, searchParams } = viewProperties;
  const { req } = initPageResult;
  const { payload, i18n, user } = req;
  const { admin: adminRoute, api: apiRoute } = payload.config.routes;
  if (!user || !isFullAdmin({ req })) redirect(adminRoute);
  const locale = getAdminLocale(i18n);
  const route = `${adminRoute}/audit-log`;

  const parameter = (name: string): string | undefined => {
    const value = searchParams?.[name];
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const filters = parseAuditLogFilters(parameter);
  const before = parameter('before');

  await recordOpening(req);
  const events = await findAuditEvents(toAuditEventWhere(filters), PROTOCOL_PAGE_SIZE + 1, before);
  const shown = events.slice(0, PROTOCOL_PAGE_SIZE);
  const context = {
    entities: listAdminEntities(payload.config, i18n),
    userNames: await findTargetUserNames(shown),
    auditAddresses: await findAuditAddresses(shown.map((event) => event.id)),
    adminRoute,
    locale,
  };

  return (
    <ProtocolPage
      viewProperties={viewProperties}
      title={texts.title[locale]}
      intro={texts.intro[locale]}
      route={route}
      filters={{ ...filters }}
      tabs={{
        name: 'area',
        options: AUDIT_AREAS.map((area) => ({ value: area, label: areaLabels[area][locale] })),
      }}
      fields={[
        { name: 'person', type: 'text', label: texts.person[locale] },
        {
          name: 'action',
          type: 'select',
          label: texts.what[locale],
          options: AUDIT_ACTIONS.map((action) => ({
            value: action,
            label: actionLabels[action][locale],
          })),
        },
        { name: 'target', type: 'text', label: texts.targetId[locale] },
        { name: 'from', type: 'day', label: texts.from[locale] },
        { name: 'until', type: 'day', label: texts.until[locale] },
      ]}
      exportLink={{
        url: `${apiRoute}/audit-log/export-csv?${stringify(filters)}`,
        label: texts.exportCsv[locale],
      }}
      entries={shown.map((event) => toProtocolEntry(describeAuditEvent(event, context)))}
      hasOlder={events.length > PROTOCOL_PAGE_SIZE}
      before={before}
    />
  );
}
