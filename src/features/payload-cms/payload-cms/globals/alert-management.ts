import {
  EMERGENCY_HANDLER_ROLES,
  EMERGENCY_READER_ROLES,
  hasAccessToThisHelper,
  hiddenUnlessRole,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { GlobalConfig } from 'payload';

/**
 * The page of the emergency alerts. The global stores nothing: its rules say who opens the page
 * and who handles an alert there, and the alerts themselves come from tRPC, which checks the
 * same roles.
 */
export const AlertManagement: GlobalConfig = {
  slug: 'alert-management',
  label: {
    en: 'Emergency Alerts',
    de: 'Notfall Alarme',
    fr: "Alertes d'urgence",
  },
  access: {
    read: hasAccessToThisHelper({ requiredRoles: EMERGENCY_READER_ROLES }),
    update: hasAccessToThisHelper({ requiredRoles: EMERGENCY_HANDLER_ROLES }),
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
    hidden: hiddenUnlessRole(EMERGENCY_READER_ROLES),
  },
  fields: [
    {
      name: 'dummy',
      type: 'text',
      hidden: true,
    },
  ],
};
