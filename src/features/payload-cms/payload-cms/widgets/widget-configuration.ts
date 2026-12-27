import { environmentVariables } from '@/config/environment-variables';
import {
  EMERGENCY_READER_ROLES,
  hasAccessToThisUser,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { auth } from '@/utils/auth';
import { isValidNextAuthUser } from '@/utils/auth-helpers';
import type { Widget, WidgetInstance } from 'payload';

export const enabledWidgets: Widget[] = [
  {
    slug: 'emergency-alerts',
    Component: '@/features/payload-cms/payload-cms/widgets/emergency-widget#default',
  },
  {
    slug: 'presence-count',
    Component: '@/features/presence/payload-cms/widgets/presence-count-widget#default',
  },
  {
    slug: 'user-count',
    Component: '@/features/payload-cms/payload-cms/widgets/user-count-widget#default',
  },
  {
    slug: 'email-stats',
    Component: '@/features/payload-cms/payload-cms/widgets/email-stats-widget#default',
  },
  {
    slug: 'admin-areas',
    label: { de: 'Bereiche', en: 'Areas', fr: 'Domaines' },
    Component: '@/features/payload-cms/payload-cms/widgets/admin-areas-widget#default',
    minWidth: 'medium',
  },
];

export const widgetDefaultLayout = async (): Promise<WidgetInstance[]> => {
  const session = await auth();
  const user = isValidNextAuthUser(session?.user) ? session.user : undefined;

  const sessionUser = { group_ids: user?.group_ids ?? [] };
  const seesAlerts = hasAccessToThisUser({
    user: sessionUser,
    requiredRoles: EMERGENCY_READER_ROLES,
  });
  const seesStatistics = hasAccessToThisUser({
    user: sessionUser,
    requiredRoles: [Roles.FullAdmin, Roles.WebCoreTeam],
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layout: WidgetInstance<any>[] = [];

  // what may need action stands on top, the user counts stand below the areas, which editors come for
  if (seesAlerts) {
    layout.push({ widgetSlug: 'emergency-alerts', width: seesStatistics ? 'small' : 'full' });
  }
  if (seesStatistics) {
    layout.push({ widgetSlug: 'email-stats', width: seesAlerts ? 'large' : 'full' });
  }

  layout.push({ widgetSlug: 'admin-areas', width: 'full' });

  if (seesStatistics) {
    const showPresence = environmentVariables.FEATURE_ENABLE_PRESENCE_TRACKING;
    if (showPresence) layout.push({ widgetSlug: 'presence-count', width: 'medium' });
    layout.push({ widgetSlug: 'user-count', width: showPresence ? 'medium' : 'full' });
  }

  return layout;
};
