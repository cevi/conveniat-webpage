import { environmentVariables } from '@/config/environment-variables';
import {
  hasAdminOrWebAccess,
  isFullAdminUser,
  shouldHideInAdminPanel,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { GlobalConfig } from 'payload';

export const CampsitePresenceGlobal: GlobalConfig = {
  slug: 'campsite-presence',
  label: {
    en: 'Campsite Presence',
    de: 'Personen auf dem Lagerplatz',
    fr: 'Présence sur le terrain de camp',
  },
  access: {
    read: () => true,
    update: hasAdminOrWebAccess,
  },
  admin: {
    group: AdminPanelDashboardGroups.AppOperations.label,
    hideAPIURL: true,

    hidden: (args): boolean => {
      if (!environmentVariables.FEATURE_ENABLE_PRESENCE_TRACKING) {
        return true;
      }
      return shouldHideInAdminPanel(args);
    },
  },
  fields: [
    {
      name: 'densityPlot',
      type: 'ui',
      admin: {
        components: {
          Field: '@/features/presence/payload-cms/components/density-plot-field',
        },
      },
    },
    {
      name: 'openPeopleList',
      type: 'ui',
      admin: {
        // it opens the users filtered by who is present, which the web core team may not read
        condition: (_data, _siblingData, { user }): boolean => isFullAdminUser(user),
        components: {
          Field: '@/features/presence/payload-cms/components/open-people-list-field',
        },
      },
    },
    {
      name: 'startDate',
      label: {
        en: 'Presence Tracking Start Date',
        de: 'Startdatum der Anwesenheitserfassung',
        fr: 'Date de début du suivi de présence',
      },
      type: 'date',
      required: false,
    },
    {
      name: 'endDate',
      label: {
        en: 'Presence Tracking End Date',
        de: 'Enddatum der Anwesenheitserfassung',
        fr: 'Date de fin du suivi de présence',
      },
      type: 'date',
      required: false,
    },
  ],
};
export default CampsitePresenceGlobal;
