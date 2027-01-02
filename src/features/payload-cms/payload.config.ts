import { environmentVariables as env } from '@/config/environment-variables';
import { createImportPaymentsEndpoint } from '@/features/billing-core/import-payments-endpoint';
import { billingEndpoints } from '@/features/billing/api/billing-endpoints';
import { campPaymentImporter } from '@/features/billing/services/payment-import';
import { buildSecureConfig } from '@/features/payload-cms/payload-cms/access-rules/build-secure-config';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { collectionsConfig } from '@/features/payload-cms/payload-cms/collections';
import { UserCollection } from '@/features/payload-cms/payload-cms/collections/user-collection';
import { emailSettings } from '@/features/payload-cms/payload-cms/email-settings';
import { autoTranslateHandler } from '@/features/payload-cms/payload-cms/endpoints/auto-translate';
import { proofreadHandler } from '@/features/payload-cms/payload-cms/endpoints/proofread';
import { dropRouteInfo } from '@/features/payload-cms/payload-cms/global-routes';
import { globalConfig } from '@/features/payload-cms/payload-cms/globals';
import { onPayloadInit } from '@/features/payload-cms/payload-cms/initialization';
import { LOCALE, locales } from '@/features/payload-cms/payload-cms/locales';
import { formPluginConfiguration } from '@/features/payload-cms/payload-cms/plugins/form/form-plugin-configuration';
import { importExportConfiguration } from '@/features/payload-cms/payload-cms/plugins/import-export-plugin-configuration';
import { lexicalEditor } from '@/features/payload-cms/payload-cms/plugins/lexical-editor';
import { mcpPluginConfiguration } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-plugin-configuration';
import { redirectsPluginConfiguration } from '@/features/payload-cms/payload-cms/plugins/redirects/redirects-plugin-configuration';
import { redirectsTranslationsDE } from '@/features/payload-cms/payload-cms/plugins/redirects/redirects-translations-de';
import { s3StoragePlugins } from '@/features/payload-cms/payload-cms/plugins/s3-storage-plugin-configuration';
import { searchPluginConfiguration } from '@/features/payload-cms/payload-cms/plugins/search/search-plugin-configuration';
import {
  withActiveJobTracking,
  withActiveWorkflowTracking,
} from '@/features/payload-cms/payload-cms/tasks/active-job-tracking';
import { visitDayPaymentImporter } from '@/features/visit-day/billing/visit-day-payment-import';

import { auditLogExportHandler } from '@/features/payload-cms/payload-cms/audit-log/audit-log-export-endpoint';
import { cleanupAuditLogTask } from '@/features/payload-cms/payload-cms/audit-log/cleanup-audit-log-task';
import { recordRefusedMcpRequestsTask } from '@/features/payload-cms/payload-cms/audit-log/record-refused-mcp-requests-task';
import { cleanupTemporaryFormFilesTask } from '@/features/payload-cms/payload-cms/tasks/cleanup-temporary-form-files';
import { drainEmailOutboxTask } from '@/features/payload-cms/payload-cms/tasks/drain-email-outbox';
import { drainPushQueueTask } from '@/features/payload-cms/payload-cms/tasks/drain-push-queue';
import { extractPdfPagesTask } from '@/features/payload-cms/payload-cms/tasks/extract-pdf-pages';
import { fetchSmtpBouncesTask } from '@/features/payload-cms/payload-cms/tasks/fetch-smtp-bounces';
import { generateBillsTask } from '@/features/payload-cms/payload-cms/tasks/generate-bills';
import { generatePdfThumbnailTask } from '@/features/payload-cms/payload-cms/tasks/generate-pdf-thumbnail';
import { keepCeviDatabaseSessionAliveTask } from '@/features/payload-cms/payload-cms/tasks/keep-cevidb-session-alive';
import { publishScheduledAnnouncementsTask } from '@/features/payload-cms/payload-cms/tasks/publish-scheduled-announcements';
import { refreshUserHoefeTask } from '@/features/payload-cms/payload-cms/tasks/refresh-user-hoefe';
import { runDailyBillingTask } from '@/features/payload-cms/payload-cms/tasks/run-daily-billing';
import { sendBillsTask } from '@/features/payload-cms/payload-cms/tasks/send-bills';
import { sendElsWebhooksTask } from '@/features/payload-cms/payload-cms/tasks/send-els-webhooks';
import { sendPflichtangabenRemindersTask } from '@/features/payload-cms/payload-cms/tasks/send-pflichtangaben-reminders';
import { sendVisitDayBillTask } from '@/features/payload-cms/payload-cms/tasks/send-visit-day-bill';
import { sendWeeklyReportTask } from '@/features/payload-cms/payload-cms/tasks/send-weekly-report';
import { syncAccessGroupMembersTask } from '@/features/payload-cms/payload-cms/tasks/sync-access-group-members';
import { syncActivePiketMembersTask } from '@/features/payload-cms/payload-cms/tasks/sync-active-piket-members';
import { syncFunktionenTask } from '@/features/payload-cms/payload-cms/tasks/sync-funktionen';
import { syncNewUserAnnouncementChatsTask } from '@/features/payload-cms/payload-cms/tasks/sync-new-user-announcement-chats';
import { syncParticipantsTask } from '@/features/payload-cms/payload-cms/tasks/sync-participants';
import { writeBackPaymentsTask } from '@/features/payload-cms/payload-cms/tasks/write-back-payments';
import { smartphoneBreakpoints } from '@/features/payload-cms/utils/smartphone-breakpoints';
import { autoCheckoutPresenceTask } from '@/features/presence/payload-cms/tasks/auto-checkout-presence';
import { sendScheduleRemindersTask } from '@/features/schedule/payload-cms/tasks/send-schedule-reminders';
import type { RoutableConfig } from '@/types/types';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { brevoContactWorkflow } from '@/features/marketing/workflows/brevo-contact-workflow';
import {
  isFullAdmin,
  shouldHideInAdminPanel,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { keepPublicErrorData } from '@/features/payload-cms/payload-cms/hooks/keep-public-error-data';
import { localizeUploadTooLarge } from '@/features/payload-cms/payload-cms/hooks/localize-upload-too-large';
import { instrumentTasks } from '@/features/payload-cms/payload-cms/utils/instrument-task';
import { customPayloadLoggerConfig } from '@/features/payload-cms/payload-cms/utils/job-logger';
import {
  MAX_UPLOAD_FILE_BYTES,
  MAX_UPLOAD_REQUEST_BYTES,
} from '@/features/payload-cms/payload-cms/utils/upload-size-limit';
import {
  enabledWidgets,
  widgetDefaultLayout,
} from '@/features/payload-cms/payload-cms/widgets/widget-configuration';
import { withVisitDayPlaces } from '@/features/visit-day/payload-cms/visit-day-submission-hooks';
import { dbConfig } from '@/lib/db/mongodb';
import type { CollectionConfig, Endpoint, JobsConfig, MetaConfig } from 'payload';
import { de } from 'payload/i18n/de';
import { en } from 'payload/i18n/en';
import { fr } from 'payload/i18n/fr';
import sharp from 'sharp';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

const defaultMetaConfig: MetaConfig = {
  title: 'Admin Panel',
  description: 'conveniat27 - Admin Panel',
  icons: [
    {
      rel: 'icon',
      type: 'image/svg+xml',
      url: '/favicon.svg',
    },
  ],
  titleSuffix: ' | conveniat27',
  openGraph: {
    title: 'conveniat27 - Admin Panel',
    description: 'conveniat27 - Admin Panel',
    images: [
      {
        url: '/favicon.svg',
        width: 75,
        height: 75,
      },
    ],
  },
};

const payloadConfigAdminSettings: RoutableConfig['admin'] = {
  suppressHydrationWarning: true,
  avatar: 'default',
  meta: defaultMetaConfig,
  components: {
    graphics: {
      Icon: '@/components/svg-logos/conveniat-logo.tsx#ConveniatLogo',
      Logo: '@/components/svg-logos/conveniat-logo.tsx#ConveniatLogo',
    },
    beforeDashboard: [
      {
        path: '@/features/payload-cms/payload-cms/components/dashboard-welcome-banner',
      },
    ],
    afterLogin: [
      {
        path: '@/features/payload-cms/payload-cms/components/login-page/admin-panel-login-page',
      },
    ],
    Nav: '@/features/payload-cms/payload-cms/components/admin-nav/admin-nav',
    actions: [
      // Payload shows them in reverse order
      '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-action',
      '@/features/concepts/payload-cms/components/concept-help-link',
    ],
    providers: [
      '@/features/payload-cms/payload-cms/components/upload-size-guard#UploadSizeGuard',
      '@/features/payload-cms/payload-cms/components/document-uploads#DocumentUploads',
      '@/features/payload-cms/payload-cms/components/form-state-without-files#FormStateWithoutFiles',
      '@/features/payload-cms/payload-cms/components/refused-locale-copy#RefusedLocaleCopy',
    ],
    views: {
      // replaces Payload's own page, to offer admin mode to whoever only lacks it
      unauthorized: {
        Component:
          '@/features/payload-cms/payload-cms/components/admin-mode/admin-unauthorized-view#default',
        path: '/unauthorized',
      },
      accessOverview: {
        Component: '@/features/payload-cms/payload-cms/views/access-overview-view#default',
        path: '/access-overview',
        exact: true,
      },
      auditLog: {
        Component: '@/features/payload-cms/payload-cms/audit-log/audit-log-view#default',
        path: '/audit-log',
        exact: true,
      },
      conceptOverview: {
        Component: '@/features/concepts/payload-cms/concept-overview-view#default',
        path: '/concept-overview',
        exact: true,
      },
      forumProtocol: {
        Component: '@/features/payload-cms/payload-cms/views/forum-protocol-view#default',
        path: '/forum-protocol',
        exact: true,
      },
      adminSessions: {
        Component: '@/features/payload-cms/payload-cms/views/admin-sessions-view#default',
        // not `/admin-…`: Payload cuts the first `/admin` out of an address to find the title of its
        // tab, and such a page reads "Nicht gefunden"
        path: '/sessions',
        exact: true,
      },
      blockedPeople: {
        Component: '@/features/payload-cms/payload-cms/views/blocked-people-view#default',
        path: '/blocked-people',
        exact: true,
      },
      mergeUsers: {
        Component: '@/features/payload-cms/payload-cms/views/merge-users-view#default',
        path: '/merge-users',
        exact: true,
      },
      hofShiftQuotas: {
        Component: '@/features/payload-cms/payload-cms/views/hof-shift-quota-view#default',
        path: '/schicht-kontingente',
        exact: true,
      },
      materialSetup: {
        Component: '@/features/material/payload-cms/material-setup-view#default',
        path: '/material-setup',
        exact: true,
      },
      storyBoard: {
        Component: '@/features/story/payload-cms/story-board-view#default',
        path: '/story-board',
        exact: true,
      },
    },
  },
  user: UserCollection.slug,
  importMap: {
    baseDir: path.resolve(dirname),
  },
  dateFormat: 'yyyy-MM-dd HH:mm',
  timezones: {
    supportedTimezones: [{ label: 'Europe/Zurich', value: 'Europe/Zurich' }],
    defaultTimezone: 'Europe/Zurich',
  },
  livePreview: {
    // We pass a DUMMY string literal here.
    // If it is a string literal, the Payload CMS Server Action abort bug is neutralized
    // because views/Edit/index.js ignores modifying `livePreviewURL` from the server response.
    // The real URL is hydrated and synced precisely via `LivePreviewRestorer` in `beforeDocumentControls`.
    // The default locale 'de' omits the prefix.
    url: `${env.APP_HOST_URL}/preview-fallback?preview=true`,
    breakpoints: smartphoneBreakpoints,
    collections: ['generic-page', 'timeline', 'forms', 'camp-map-annotations', 'announcements'],
  },
  dashboard: {
    widgets: enabledWidgets,
    defaultLayout: widgetDefaultLayout,
  },
};

const jobsConfig: JobsConfig = {
  /**
   * Who may run, queue or cancel jobs over the REST API. Payload leaves all three to every
   * logged-in user, which here is every camp participant: `/api/payload-jobs/run` then drains
   * every queue inside one participant's request. The scheduler and the code that queues a job
   * use the local API, which these rules do not touch.
   */
  access: { run: isFullAdmin, queue: isFullAdmin, cancel: isFullAdmin },
  /**
   * IMPORTANT: Keep `deleteJobOnComplete` as `false`.
   *
   * Setting this to `true` is a global setting that will automatically delete all completed jobs
   * for every type of task across the entire application, which makes debugging other workflows harder.
   * If a specific task needs to clean up its own jobs (e.g. `fetchSmtpBounces`), it should handle
   * deletion locally within its own `onSuccess` hook instead.
   */
  deleteJobOnComplete: false,
  /**
   * IMPORTANT: Leave `jobs.runHooks` off.
   *
   * Payload appends a task log entry with `updateJob({ log: { $push: entry } })`. The database
   * path understands that operator; `payload.update()` does not, and its field validation only
   * accepts an array for an array field. With `runHooks` on, every job therefore failed its own
   * final bookkeeping write with "Das folgende Feld ist nicht korrekt: Status > Log", around
   * 1600 times an hour, and stayed marked as processing. Payload deprecates the setting and
   * warns that it "drastically" slows the queue down.
   *
   * The read hooks below are unaffected: they run on `payload.find`, which the admin panel uses
   * either way. Only writes from inside the queue skip the hooks, and the one write hook that
   * depended on them now lives in `active-job-tracking.ts`.
   */
  runHooks: false,
  jobsCollectionOverrides: ({ defaultJobsCollection }) => {
    const fields = defaultJobsCollection.fields.map((field) => {
      if (
        'name' in field &&
        field.type === 'json' &&
        ['input', 'error', 'taskStatus'].includes(field.name)
      ) {
        return {
          ...field,
          admin: {
            ...field.admin,
            components: {
              ...field.admin?.components,
              Field: '@/features/payload-cms/payload-cms/components/simple-json-field',
            },
          },
        };
      }
      if ('name' in field && field.name === 'log' && 'fields' in field) {
        return {
          ...field,
          fields: field.fields.map((subField) => {
            if (
              'name' in subField &&
              subField.type === 'json' &&
              ['input', 'output', 'error'].includes(subField.name)
            ) {
              return {
                ...subField,
                admin: {
                  ...subField.admin,
                  components: {
                    ...subField.admin?.components,
                    Field: '@/features/payload-cms/payload-cms/components/simple-json-field',
                  },
                },
              };
            }
            return subField;
          }),
        };
      }
      return field;
    });

    return {
      ...defaultJobsCollection,
      admin: {
        ...defaultJobsCollection.admin,
        hidden: shouldHideInAdminPanel,
        group: AdminPanelDashboardGroups.BackofficeSystem.label,
        groupBy: false,
        defaultColumns: ['id', 'workflowSlug', 'taskSlug', 'processing', 'createdAt', 'updatedAt'],
        components: {
          ...defaultJobsCollection.admin?.components,
          beforeListTable: ['@/features/payload-cms/payload-cms/components/jobs-summary-banner'],
        },
      },
      fields,
    };
  },
  // `withActiveJobTracking` sits inside the span so the worker publishes the id of a job it
  // is running; `instrumentTasks` wraps the whole run, so the span covers both.
  tasks: instrumentTasks(
    [
      fetchSmtpBouncesTask,
      generatePdfThumbnailTask,
      extractPdfPagesTask,
      publishScheduledAnnouncementsTask,
      drainPushQueueTask,
      sendElsWebhooksTask,
      drainEmailOutboxTask,
      keepCeviDatabaseSessionAliveTask,
      syncActivePiketMembersTask,
      syncNewUserAnnouncementChatsTask,
      syncParticipantsTask,
      generateBillsTask,
      sendBillsTask,
      sendWeeklyReportTask,
      sendPflichtangabenRemindersTask,
      runDailyBillingTask,
      writeBackPaymentsTask,
      sendVisitDayBillTask,
      cleanupTemporaryFormFilesTask,
      cleanupAuditLogTask,
      recordRefusedMcpRequestsTask,
      refreshUserHoefeTask,
      syncFunktionenTask,
      syncAccessGroupMembersTask,
      autoCheckoutPresenceTask,
      sendScheduleRemindersTask,
    ].map((task) => withActiveJobTracking(task)),
  ),
  workflows: [brevoContactWorkflow].map((workflow) => withActiveWorkflowTracking(workflow)),
};

const customEndpoints: Endpoint[] = [
  {
    path: '/auto-translate',
    method: 'post',
    handler: autoTranslateHandler,
  },
  {
    path: '/proofread',
    method: 'post',
    handler: proofreadHandler,
  },
  { path: '/audit-log/export-csv', method: 'get', handler: auditLogExportHandler },
  ...billingEndpoints,
  // the Besuchstag claims its payments by their reference; the camp bills take the rest
  createImportPaymentsEndpoint([visitDayPaymentImporter, campPaymentImporter]),
];

export const payloadConfig: RoutableConfig = {
  logger: customPayloadLoggerConfig,
  serverURL: env.APP_HOST_URL,
  onInit: onPayloadInit,
  admin: payloadConfigAdminSettings,
  endpoints: [...customEndpoints],
  collections: collectionsConfig,
  editor: lexicalEditor,
  globals: globalConfig,
  hooks: {
    afterError: [keepPublicErrorData, localizeUploadTooLarge],
  },
  upload: {
    uploadTimeout: 300_000,
    limits: { fileSize: MAX_UPLOAD_FILE_BYTES },
    requestSizeLimit: MAX_UPLOAD_REQUEST_BYTES,
    // Spool uploads to disk rather than holding them in the container's memory. The default
    // directory is the relative `tmp`, which resolves under /app, where the app user cannot write.
    useTempFiles: true,
    tempFileDir: os.tmpdir(),
  },
  localization: {
    locales,
    defaultLocale: LOCALE.DE,
    fallback: false,
  },
  graphQL: {
    disable: true, // we don't need GraphQL for this project
    disablePlaygroundInProduction: true,
  },
  secret: env.PAYLOAD_SECRET,
  // Payload checks this list only for its own `payload-token` cookie, which the disabled local
  // strategy never sets. The Cevi.DB session is checked in `getAuthenticateUsingCeviDB`.
  csrf: [env.APP_HOST_URL],
  typescript: {
    autoGenerate: false,
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: dbConfig,
  /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
  sharp: sharp,
  telemetry: false,
  plugins: [
    // the Besuchstag takes its places before the form builder sends the confirmation email
    withVisitDayPlaces(formPluginConfiguration),
    // `s3StoragePlugins` only wraps upload collections that are already in the config, so the plugin
    // that registers `imports` and `exports` has to run first
    importExportConfiguration,
    ...s3StoragePlugins,
    searchPluginConfiguration,
    redirectsPluginConfiguration,
    mcpPluginConfiguration,
  ],
  jobs: jobsConfig,
  i18n: {
    fallbackLanguage: LOCALE.DE,
    supportedLanguages: { en, de, fr },
    translations: { de: redirectsTranslationsDE },
  },
  ...emailSettings,
  folders: {
    browseByFolder: false,
    collectionOverrides: [
      // Payload names its folder collection in English only, and builds its buttons from the name
      ({ collection }): CollectionConfig => ({
        ...collection,
        labels: {
          singular: { en: 'Folder', de: 'Ordner', fr: 'Dossier' },
          plural: { en: 'Folders', de: 'Ordner', fr: 'Dossiers' },
        },
      }),
    ],
  },
};

// export the config for PayloadCMS
export default buildSecureConfig(dropRouteInfo(payloadConfig));
