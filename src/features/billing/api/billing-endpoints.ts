import {
  billingCancelHandler,
  billingDoublePaymentsPdfHandler,
  billingExportCsvHandler,
  billingExportXlsxHandler,
  billingGenerateHandler,
  billingPopulateSubeventsHandler,
  billingPreviewPdfHandler,
  billingRegenerateAllHandler,
  billingRegenerateSingleHandler,
  billingRegionReportPdfHandler,
  billingRemoveParticipantHandler,
  billingResolveReviewHandler,
  billingSendHandler,
  billingSendPflichtangabenReminderHandler,
  billingSendSingleHandler,
  billingSyncHandler,
  billingSyncSingleHandler,
  billingSyncStatusHandler,
  billingWeeklyReportPdfHandler,
} from '@/features/billing/api/bill-admin-api';
import { canAccessBilling } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { auditedBillingEndpoints } from '@/features/payload-cms/payload-cms/audit-log/audited-endpoint';
import type { Endpoint } from 'payload';

const endpoints: Endpoint[] = [
  {
    path: '/confidential/billing/sync',
    method: 'post',
    handler: billingSyncHandler,
  },
  {
    path: '/confidential/billing/sync-single',
    method: 'post',
    handler: billingSyncSingleHandler,
  },
  {
    path: '/confidential/billing/sync-status',
    method: 'get',
    handler: billingSyncStatusHandler,
  },
  {
    path: '/confidential/billing/generate',
    method: 'post',
    handler: billingGenerateHandler,
  },
  {
    path: '/confidential/billing/regenerate-all',
    method: 'post',
    handler: billingRegenerateAllHandler,
  },
  {
    path: '/confidential/billing/regenerate-single',
    method: 'post',
    handler: billingRegenerateSingleHandler,
  },
  {
    path: '/confidential/billing/remove-participant',
    method: 'post',
    handler: billingRemoveParticipantHandler,
  },
  {
    path: '/confidential/billing/resolve-review',
    method: 'post',
    handler: billingResolveReviewHandler,
  },
  {
    path: '/confidential/billing/send',
    method: 'post',
    handler: billingSendHandler,
  },
  {
    path: '/confidential/billing/send-single',
    method: 'post',
    handler: billingSendSingleHandler,
  },
  {
    path: '/confidential/billing/send-pflichtangaben-reminder',
    method: 'post',
    handler: billingSendPflichtangabenReminderHandler,
  },
  {
    path: '/confidential/billing/export-csv',
    method: 'get',
    handler: billingExportCsvHandler,
  },
  {
    path: '/confidential/billing/export-xlsx',
    method: 'get',
    handler: billingExportXlsxHandler,
  },
  {
    path: '/confidential/billing/weekly-report-pdf',
    method: 'get',
    handler: billingWeeklyReportPdfHandler,
  },
  {
    path: '/confidential/billing/region-report-pdf',
    method: 'get',
    handler: billingRegionReportPdfHandler,
  },
  {
    path: '/confidential/billing/double-payments-pdf',
    method: 'get',
    handler: billingDoublePaymentsPdfHandler,
  },
  {
    path: '/confidential/billing/preview-pdf',
    method: 'get',
    handler: billingPreviewPdfHandler,
  },
  {
    path: '/confidential/billing/cancel',
    method: 'post',
    handler: billingCancelHandler,
  },
  {
    path: '/confidential/billing/populate-subevents',
    method: 'post',
    handler: billingPopulateSubeventsHandler,
  },
];

export const billingEndpoints: Endpoint[] = auditedBillingEndpoints(endpoints, {
  entity: 'collections/bill-participants',
  access: canAccessBilling,
  // asked every few seconds while a job runs, and holds its progress alone
  silent: ['/confidential/billing/sync-status'],
  samples: ['/confidential/billing/preview-pdf'],
});
