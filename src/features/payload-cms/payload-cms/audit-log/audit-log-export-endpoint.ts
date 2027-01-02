import { isFullAdmin } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { findAuditAddresses } from '@/features/payload-cms/payload-cms/audit-log/audit-addresses';
import { AUDIT_LOG_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { toCsvCell } from '@/features/payload-cms/payload-cms/audit-log/audit-log-csv';
import {
  findAuditEvents,
  findTargetUserNames,
  parseAuditLogFilters,
  toAuditEventWhere,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import { auditLogTexts as texts } from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import type { DescribedAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import { describeAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import {
  auditActorOf,
  recordAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import {
  getAdminLocale,
  listAdminEntities,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale } from '@/types/types';
import type { PayloadHandler } from 'payload';

const BATCH_SIZE = 1000;

const toCsvLine = (cells: string[]): string =>
  `${cells.map((cell) => toCsvCell(cell)).join(',')}\r\n`;

const headerLine = (locale: Locale): string =>
  toCsvLine([
    texts.time[locale],
    texts.person[locale],
    texts.roles[locale],
    texts.what[locale],
    texts.exactly[locale],
    texts.details[locale],
    texts.about[locale],
    texts.name[locale],
    'ID',
  ]);

const eventLine = (event: DescribedAuditEvent, targetId: string, locale: Locale): string =>
  toCsvLine([
    event.time,
    [event.person, event.channel].filter((part) => part !== '').join(', '),
    event.roles,
    event.hasFailed ? `${event.action} (${texts.failed[locale]})` : event.action,
    event.summary,
    event.details.join('; '),
    event.entity,
    event.target,
    targetId,
  ]);

/**
 * `GET /api/audit-log/export-csv`: the log with the filters of the page, for full admins. The
 * export is an entry itself, written before the first line is sent.
 */
export const auditLogExportHandler: PayloadHandler = async (request) => {
  if (!isFullAdmin({ req: request })) {
    return Response.json({ error: 'Unauthorized' }, { status: 403 });
  }
  const { payload, i18n, searchParams } = request;
  const locale = getAdminLocale(i18n);
  const filters = parseAuditLogFilters((name) => searchParams.get(name) ?? undefined);
  try {
    await recordAuditEvent({
      ...auditActorOf(request),
      area: 'log',
      action: 'exported',
      entity: AUDIT_LOG_ENTITY,
      details: { operation: 'export-csv', fields: Object.keys(filters) },
    });
  } catch {
    return Response.json({ error: 'The audit log is not available.' }, { status: 503 });
  }

  const where = toAuditEventWhere(filters);
  const entities = listAdminEntities(payload.config, i18n);
  const encoder = new TextEncoder();
  let before: string | undefined;
  // read in batches as the browser takes them, so two years of entries never sit in memory
  const body = new ReadableStream<Uint8Array>({
    start: (controller): void => {
      controller.enqueue(encoder.encode(`\uFEFF${headerLine(locale)}`));
    },
    pull: async (controller): Promise<void> => {
      const events = await findAuditEvents(where, BATCH_SIZE, before);
      const context = {
        entities,
        userNames: await findTargetUserNames(events),
        auditAddresses: await findAuditAddresses(events.map((event) => event.id)),
        adminRoute: payload.config.routes.admin,
        locale,
      };
      const lines = events.map((event) =>
        eventLine(describeAuditEvent(event, context), event.targetId ?? '', locale),
      );
      if (lines.length > 0) controller.enqueue(encoder.encode(lines.join('')));
      before = events.at(-1)?.id;
      if (events.length < BATCH_SIZE) controller.close();
    },
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
};
