import type { WeeklySlotConfig } from '@/features/billing-core/weekly-slot';
import { isWeeklySlotDue } from '@/features/billing-core/weekly-slot';
import {
  buildFinanceCsvRows,
  findVisitDayFinanceRows,
} from '@/features/billing/services/csv-export-service';
import {
  buildDoublePaymentAttachment,
  findDoublePaymentReport,
} from '@/features/billing/services/double-payment-report';
import { buildFinanceOverviewWorkbook } from '@/features/billing/services/finance-overview-export';
import { buildRegionReportAttachment } from '@/features/billing/services/region-report-document';
import type { WeeklyReport } from '@/features/billing/services/weekly-report';
import { buildWeeklyReport } from '@/features/billing/services/weekly-report';
import {
  buildWeeklyReportAttachment,
  findWeeklyReportParticipants,
} from '@/features/billing/services/weekly-report-document';
import { findRegionReport } from '@/features/payload-cms/payload-cms/region-report/find-region-report';
import { queueBackgroundEmail } from '@/features/payload-cms/payload-cms/utils/email-outbox';
import type { BillParticipant } from '@/features/payload-cms/payload-types';
import type { Payload } from 'payload';

/** The scheduled-report settings, as stored on the `bill-settings` global. */
export interface ScheduledReportConfig extends WeeklySlotConfig {
  recipients?: string | null;
  attachPdf?: boolean | null;
  attachExcel?: boolean | null;
  subject?: string | null;
  body?: string | null;
  financeSubject?: string | null;
  financeBody?: string | null;
  lastSentAt?: string | null;
}

export interface WeeklyReportSendSummary {
  sent: boolean;
  /** Why nothing was sent, when nothing was. */
  reason?: string | undefined;
  recipients?: string[] | undefined;
  attachments?: string[] | undefined;
  generalRecipients?: string[] | undefined;
  financeRecipients?: string[] | undefined;
}

export interface SendWeeklyReportOptions {
  /** Skips the schedule check so an operator can trigger a test send. */
  force?: boolean | undefined;
  /**
   * Identifies the run across workers. Passed to the run lock so duplicate worker
   * executions of the same job can be recognised and silently skipped.
   */
  runOwner?: string | undefined;
  /** Overrides current timestamp (useful for testing or simulation). */
  now?: Date | undefined;
}

/** The weekly report's slot, which is the shared schedule check under its own name. */
export function isReportDue(
  config: ScheduledReportConfig | null | undefined,
  now: Date,
): { due: boolean; reason?: string | undefined } {
  return isWeeklySlotDue(config, now);
}

/** Splits the comma-separated recipient list an operator typed. */
export function parseRecipients(...lists: (string | null | undefined)[]): string[] {
  for (const list of lists) {
    const addresses = (list ?? '')
      .split(/[,;]/)
      .map((address) => address.trim())
      .filter((address) => address !== '');
    if (addresses.length > 0) return addresses;
  }
  return [];
}

/** Fills the placeholders the subject and body may use. */
export function applyReportPlaceholders(template: string, report: WeeklyReport): string {
  return template
    .replaceAll('{{date}}', report.generatedAt.toLocaleDateString('de-CH'))
    .replaceAll('{{total}}', String(report.totals.participants))
    .replaceAll('{{new}}', String(report.newSinceLastWeek))
    .replaceAll('{{blocked}}', String(report.totals.blocked));
}

/**
 * The report by region goes out with the general one. It reads forms the editors may change, so
 * a failure here costs this attachment and not the whole mail.
 */
async function findRegionAttachment(
  payload: Payload,
  participants: BillParticipant[],
  now: Date,
): Promise<{ filename: string; content: Buffer } | undefined> {
  try {
    const regionReport = await findRegionReport(payload, participants, now);
    if (regionReport === undefined) return undefined;
    return await buildRegionReportAttachment(regionReport);
  } catch (error) {
    payload.logger.error({ err: error, msg: 'Regional report failed; sending without it.' });
    return undefined;
  }
}

/**
 * Builds the weekly report and emails it.
 *
 * The mails go into the outgoing mail queue like every other background mail, so a report
 * that falls into an hour full of bills waits for room instead of being refused.
 *
 * Clean separation between General Report and Finance Mail:
 * - `config.recipients` receives the general registration report and the report by region (PDF).
 *   Crucially, this email NEVER contains the confidential billing Excel sheet.
 * - `settings.financeEmailRecipients` receives the finance overview with the Excel sheet,
 *   the overview PDF and the double payments PDF.
 *
 * Uses a Redis run lock (`BillingTaskSlug.SendWeeklyReport`) to guarantee that only one
 * worker across all replicas can build and send the report simultaneously.
 */
export async function sendWeeklyReport(
  payload: Payload,
  options: SendWeeklyReportOptions = {},
): Promise<WeeklyReportSendSummary> {
  const settings = await payload.findGlobal({ slug: 'bill-settings', context: { internal: true } });
  const config = (settings as { scheduledReport?: ScheduledReportConfig }).scheduledReport;
  const now = options.now ?? new Date();

  if (options.force !== true) {
    const due = isReportDue(config, now);
    if (!due.due) return { sent: false, reason: due.reason };
  }

  const generalRecipients = parseRecipients(config?.recipients);
  const financeRecipients = parseRecipients(settings.financeEmailRecipients);

  if (generalRecipients.length === 0 && financeRecipients.length === 0) {
    return { sent: false, reason: 'No recipients configured.' };
  }

  // Acquire run lock across replicas
  const { RedisRunLockAdapter } =
    await import('@/features/billing/adapters/redis-run-lock.adapter');
  const { classifyLockConflict } = await import('@/features/billing/ports/run-lock.port');
  const { BillingTaskSlug } = await import('@/features/billing/types');
  const { randomUUID } = await import('node:crypto');

  const owner = options.runOwner ?? `request:${randomUUID()}`;
  let lockRelease: () => Promise<void>;

  try {
    const lockResult = await new RedisRunLockAdapter().acquire(
      BillingTaskSlug.SendWeeklyReport,
      15 * 60, // 15 minutes TTL
      owner,
    );

    if (!lockResult.acquired) {
      if (classifyLockConflict(lockResult.heldBy, owner) === 'duplicate-worker') {
        payload.logger.info(
          `Weekly report for job ${owner} is already running on another worker; skipping duplicate execution.`,
        );
        return {
          sent: false,
          reason: 'Weekly report is already running on another worker.',
        };
      }

      payload.logger.warn(
        `Refused to start weekly report for ${owner}: run ${lockResult.heldBy ?? 'unknown'} holds the lock.`,
      );
      return {
        sent: false,
        reason: `Weekly report is already running (held by ${lockResult.heldBy ?? 'unknown'}).`,
      };
    }
    lockRelease = lockResult.lock.release;
  } catch (error) {
    payload.logger.error({
      err: error instanceof Error ? error : new Error(String(error)),
      msg: 'Failed to acquire Redis run lock for weekly report. Skipping execution.',
    });
    return {
      sent: false,
      reason: 'Failed to acquire Redis run lock for weekly report.',
    };
  }

  try {
    const participants = await findWeeklyReportParticipants(payload);

    const report = buildWeeklyReport(participants, now);
    const stamp = now.toISOString().slice(0, 10);

    // 1. Prepare PDF attachment if enabled
    let pdfAttachment: { filename: string; content: Buffer } | undefined;
    if (config?.attachPdf !== false) {
      pdfAttachment = await buildWeeklyReportAttachment(report);
    }

    const regionAttachment =
      config?.attachPdf !== false && generalRecipients.length > 0
        ? await findRegionAttachment(payload, participants, report.generatedAt)
        : undefined;

    // 2. Prepare Excel attachment if enabled and finance recipients exist
    let excelAttachment: { filename: string; content: Buffer } | undefined;
    if (config?.attachExcel !== false && financeRecipients.length > 0) {
      // Every registration: the rows carry every bill they were ever given, whatever their
      // status today, and a row without a bill yields no line.
      const rows = [
        ...buildFinanceCsvRows(participants, settings),
        ...(await findVisitDayFinanceRows(payload, settings)),
      ];
      excelAttachment = {
        filename: `rechnungsuebersicht-${stamp}.xlsx`,
        content: await buildFinanceOverviewWorkbook(rows),
      };
    }

    // 2b. The double payments go with the finance mail. Built before anything is queued: a
    // failure after the general mail is out would leave `lastSentAt` unset, and the next
    // hourly run would send the general mail a second time.
    let doublePaymentAttachment: { filename: string; content: Buffer } | undefined;
    if (config?.attachExcel !== false && financeRecipients.length > 0) {
      doublePaymentAttachment = await buildDoublePaymentAttachment(
        await findDoublePaymentReport(payload, now),
      );
    }

    const sentAttachments: string[] = [];

    // 3. Send General Registration Report (ONLY PDF, NEVER EXCEL)
    if (generalRecipients.length > 0) {
      const generalAttachments = [pdfAttachment, regionAttachment].filter(
        (attachment) => attachment !== undefined,
      );
      const subject = applyReportPlaceholders(
        config?.subject ?? 'conveniat27 – Anmeldestand vom {{date}}',
        report,
      );
      const text = applyReportPlaceholders(config?.body ?? '', report);

      await queueBackgroundEmail(payload, {
        to: generalRecipients.join(', '),
        subject,
        text,
        attachments: generalAttachments,
      });

      for (const attachment of generalAttachments) {
        if (!sentAttachments.includes(attachment.filename)) {
          sentAttachments.push(attachment.filename);
        }
      }

      payload.logger.info(
        `General weekly report queued for ${String(generalRecipients.length)} recipient(s) with ${String(generalAttachments.length)} attachment(s).`,
      );
    }

    // 4. Send Finance Overview Mail (WITH EXCEL and PDF)
    if (financeRecipients.length > 0 && config?.attachExcel !== false) {
      const financeAttachments: { filename: string; content: Buffer }[] = [];
      if (pdfAttachment) financeAttachments.push(pdfAttachment);
      if (excelAttachment) financeAttachments.push(excelAttachment);
      // Attached even when empty, so the recipients can see the check ran.
      if (doublePaymentAttachment) financeAttachments.push(doublePaymentAttachment);

      const defaultFinanceBody =
        'Guten Morgen\n\nAnbei die aktuelle Rechnungsübersicht für das conveniat27.\n\nAngemeldet: {{total}}\nNeu diese Woche: {{new}}\nNoch nicht verrechenbar: {{blocked}}\n\nDie detaillierten Buchungszeilen befinden sich in der angehängten Excel-Datei.\n\nFreundliche Grüsse\n\n{{signatur :: Ressort Finanzen}}';

      const subject = applyReportPlaceholders(
        config?.financeSubject ?? 'conveniat27 – Rechnungsübersicht vom {{date}}',
        report,
      );
      const text = applyReportPlaceholders(config?.financeBody ?? defaultFinanceBody, report);

      await queueBackgroundEmail(payload, {
        to: financeRecipients.join(', '),
        subject,
        text,
        attachments: financeAttachments,
      });

      for (const attachment of financeAttachments) {
        if (!sentAttachments.includes(attachment.filename)) {
          sentAttachments.push(attachment.filename);
        }
      }

      payload.logger.info(
        `Finance weekly report queued for ${String(financeRecipients.length)} recipient(s) with ${String(financeAttachments.length)} attachment(s).`,
      );
    }

    await payload.updateGlobal({
      slug: 'bill-settings',
      context: { internal: true },
      data: {
        scheduledReport: { ...config, lastSentAt: now.toISOString() },
      } as never,
    });

    const allRecipients = [...new Set([...generalRecipients, ...financeRecipients])];

    return {
      sent: true,
      recipients: allRecipients,
      attachments: sentAttachments,
      generalRecipients,
      financeRecipients,
    };
  } finally {
    try {
      await lockRelease();
    } catch (error) {
      payload.logger.error({
        err: error instanceof Error ? error : new Error(String(error)),
        msg: 'Failed to release Redis run lock for weekly report.',
      });
    }
  }
}
