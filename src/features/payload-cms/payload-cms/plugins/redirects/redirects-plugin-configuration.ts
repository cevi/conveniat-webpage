import {
  hasAdminOrWebAccess,
  shouldHideInAdminPanel,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { SlugField } from '@/features/payload-cms/payload-cms/shared-fields/slug-field';
import { redirectsPlugin } from '@payloadcms/plugin-redirects';
import type { TextField } from 'payload';

export const redirectsPluginConfiguration = redirectsPlugin({
  overrides: {
    slug: 'go',
    trash: true,
    admin: {
      useAsTitle: 'urlSlug',
      defaultColumns: ['urlSlug'],
      group: AdminPanelDashboardGroups.WebpageContent.label,
      components: {
        edit: {
          beforeDocumentControls: [
            {
              path: '@/features/payload-cms/payload-cms/components/qr-code/qr-code',
            },
          ],
        },
      },
      hidden: shouldHideInAdminPanel,
    },
    access: {
      read: () => true,
      update: hasAdminOrWebAccess,
      create: hasAdminOrWebAccess,
      delete: hasAdminOrWebAccess,
    },
    labels: {
      singular: {
        en: 'Redirect',
        de: 'Weiterleitung',
        fr: 'Redirection',
      },
      plural: {
        en: 'Redirects',
        de: 'Weiterleitungen',
        fr: 'Redirections',
      },
    },
    fields: ({ defaultFields }) => {
      return [
        // replace FROM field
        SlugField({
          collectionSlugDE: 'go',
          collectionSlugEN: 'go',
          collectionSlugFR: 'go',
        }),
        // skip "from" field
        ...defaultFields.filter((field) => (field as TextField).name !== 'from'),
      ];
    },
  },
  collections: ['generic-page'],
});
