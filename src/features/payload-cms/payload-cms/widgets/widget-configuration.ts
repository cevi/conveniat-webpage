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

  const cards = [
    ...(seesAlerts ? ['emergency-alerts'] : []),
    ...(seesStatistics && environmentVariables.FEATURE_ENABLE_PRESENCE_TRACKING
      ? ['presence-count']
      : []),
    ...(seesStatistics ? ['user-count', 'email-stats'] : []),
  ];
  // the cards share one row: four quarters with every card, three thirds with one less
  const width = cards.length > 3 ? 'x-small' : 'small';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layout: WidgetInstance<any>[] = cards.map((widgetSlug) => ({ widgetSlug, width }));
  layout.push({ widgetSlug: 'admin-areas', width: 'full' });
  return layout;
};
