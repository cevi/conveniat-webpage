import { environmentVariables } from '@/config/environment-variables';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import {
  canManageCeviDatabaseSession,
  ceviDatabaseSessionEndpoints,
} from '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-endpoints';
import { ceviDatabaseSessionTexts } from '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-texts';
import {
  browserCookieProblemMessages,
  findBrowserCookieProblem,
} from '@/features/payload-cms/payload-cms/utils/cevidb-browser-cookie';
import type { GlobalConfig, RequestContext } from 'payload';

/**
 * The signed-in Cevi.DB browser session that billing, the Funktionen sync and the session
 * keepalive borrow for the pages the Cevi.DB API does not cover.
 *
 * The slug is left over from the helper registration this global used to configure. It stays
 * because the stored cookie lives under it and the billing UI links to it.
 */
export const CeviDatabaseSessionGlobal: GlobalConfig = {
  slug: 'registration-management',
  label: ceviDatabaseSessionTexts.title,
  access: {
    read: canManageCeviDatabaseSession,
    update: canManageCeviDatabaseSession,
  },
  endpoints: ceviDatabaseSessionEndpoints,
  admin: {
    hidden: () => !environmentVariables.FEATURE_ENABLE_REGISTRATION_MANAGEMENT,
    group: AdminPanelDashboardGroups.BackofficeSystem.label,
    hideAPIURL: true,
    components: {
      views: {
        edit: {
          root: {
            Component:
              '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-view#default',
          },
        },
      },
    },
  },
  fields: [
    {
      name: 'browserCookie',
      type: 'text',
      validate: (
        value: unknown,
        { req }: { req: { context: RequestContext; i18n: { language: string } } },
      ): string | true => {
        // only the endpoint that deletes the cookie saves an empty value
        if (req.context['internal'] === true) return true;
        const problem = findBrowserCookieProblem(value);
        if (problem === undefined) return true;
        const language = req.i18n.language;
        const locale = language === 'fr' || language === 'en' ? language : 'de';
        return browserCookieProblemMessages[problem][locale];
      },
      hooks: {
        afterRead: [
          ({ req, value }): string => {
            if (req.context['internal'] === true) {
              return typeof value === 'string' ? value : '';
            }
            return '';
          },
        ],
      },
    },
  ],
};
