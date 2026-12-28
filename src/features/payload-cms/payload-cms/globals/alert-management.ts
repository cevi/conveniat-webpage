import {
  hasAdminOrWebAccess,
  shouldHideInAdminPanel,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { GlobalConfig } from 'payload';

export const AlertManagement: GlobalConfig = {
  slug: 'alert-management',
  label: {
    en: 'Emergency Alerts',
    de: 'Notfall Alarme',
    fr: "Alertes d'urgence",
  },
  access: {
    read: () => true,
    update: hasAdminOrWebAccess,
  },
  admin: {
    group: AdminPanelDashboardGroups.AppOperations.label,
    hideAPIURL: true,
    components: {
      views: {
        edit: {
          // `root`, so that the page brings its own title and no tabs of a document
          root: {
            Component: '@/features/payload-cms/payload-cms/views/alert-management',
          },
        },
      },
    },
    hidden: shouldHideInAdminPanel,
  },
  fields: [
    {
      name: 'dummy',
      type: 'text',
      hidden: true,
    },
  ],
};
