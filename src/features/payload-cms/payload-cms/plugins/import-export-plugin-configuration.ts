import {
  hasAdminOrWebAccess,
  isFullAdmin,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { importExportPlugin } from '@payloadcms/plugin-import-export';
import type { CollectionConfig, PayloadRequest, Where } from 'payload';

/**
 * Who opens a stored export or import: the full admins all of them, the web core team those that
 * are not of users. The file of a user export holds what whoever made it could read, so opening
 * it would show the web core team emails and groups the rules of the user fields keep from them.
 */
export const canOpenStoredFile = ({ req }: { req: PayloadRequest }): boolean | Where => {
  if (isFullAdmin({ req })) return true;
  if (!hasAdminOrWebAccess({ req })) return false;
  return { collectionSlug: { not_equals: 'users' } };
};

/**
 * Configuration for the Payload CMS Import/Export plugin.
 *
 * Enables CSV and JSON import/export for the users collection,
 * allowing admins to bulk-import users (e.g. from a participant list)
 * and export user data for reporting.
 */
export const importExportConfiguration = importExportPlugin({
  collections: [
    {
      slug: 'users',
      import: {
        // Run imports synchronously since user imports are typically small batches
        disableJobsQueue: true,
      },
      export: {
        format: 'csv',
        disableJobsQueue: true,
      },
    },
    {
      slug: 'piket-schedules',
      import: {
        disableJobsQueue: true,
      },
      export: {
        format: 'csv',
        disableJobsQueue: true,
      },
    },
  ],
  overrideExportCollection: ({
    collection,
  }: {
    collection: CollectionConfig;
  }): CollectionConfig => ({
    ...collection,
    admin: {
      ...collection.admin,
      group: AdminPanelDashboardGroups.BackofficeSystem.label,
    },
    access: {
      ...collection.access,
      read: canOpenStoredFile,
      create: hasAdminOrWebAccess,
      update: canOpenStoredFile,
      delete: canOpenStoredFile,
    },
  }),
  overrideImportCollection: ({
    collection,
  }: {
    collection: CollectionConfig;
  }): CollectionConfig => ({
    ...collection,
    admin: {
      ...collection.admin,
      group: AdminPanelDashboardGroups.BackofficeSystem.label,
    },
    access: {
      ...collection.access,
      read: canOpenStoredFile,
      update: canOpenStoredFile,
      create: hasAdminOrWebAccess,
      delete: canOpenStoredFile,
    },
  }),
});
