const mockAuth = jest.fn();
jest.mock('@/utils/auth', () => ({ auth: (): unknown => mockAuth() }));
jest.mock('@/utils/auth-helpers', () => ({
  isValidNextAuthUser: Boolean,
}));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    FEATURE_ENABLE_PRESENCE_TRACKING: true,
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_EMERGENCY_CENTER: [113],
    CEVIDB_GROUP_LVZ: [111],
    CEVIDB_GROUP_SAFETY_TEAM: [110],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));

import { widgetDefaultLayout } from '@/features/payload-cms/payload-cms/widgets/widget-configuration';

const widgetsFor = async (groupId: number): Promise<string[]> => {
  mockAuth.mockResolvedValue({ user: { group_ids: [groupId] } });
  const layout = await widgetDefaultLayout();
  return layout.map(({ widgetSlug }) => widgetSlug);
};

describe('the dashboard of the admin panel', () => {
  it('shows the full admins the alerts and the statistics', async () => {
    expect(await widgetsFor(541)).toEqual([
      'emergency-alerts',
      'email-stats',
      'admin-areas',
      'presence-count',
      'user-count',
    ]);
  });

  it('shows the web core team the statistics without the alerts', async () => {
    expect(await widgetsFor(105)).toEqual([
      'email-stats',
      'admin-areas',
      'presence-count',
      'user-count',
    ]);
  });

  it('shows whoever reads the alerts those without the statistics', async () => {
    for (const groupId of [110, 111, 113]) {
      expect(await widgetsFor(groupId)).toEqual(['emergency-alerts', 'admin-areas']);
    }
  });

  it('shows everyone else their areas alone', async () => {
    expect(await widgetsFor(106)).toEqual(['admin-areas']);
  });
});
