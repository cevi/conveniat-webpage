import { endAdminSessionAction } from '@/features/payload-cms/payload-cms/components/admin-mode/end-admin-session-action';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    BILLING_ADMIN_GROUP_ID: [900],
    CEVIDB_GROUP_MATERIAL_TEAM: [108],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [109],
    CEVIDB_GROUP_SAFETY_TEAM: [110],
    CEVIDB_GROUP_LVZ: [111],
    CEVIDB_GROUP_EMERGENCY_CENTER: [113],
    CEVIDB_GROUP_HELPER_POOL: [112],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [114],
    CEVIDB_GROUP_LOGISTICS_TEAM: [115],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));

const mockSession = jest.fn<Promise<unknown>, []>();
jest.mock('@/utils/auth', () => ({ getCachedSession: (): Promise<unknown> => mockSession() }));

const SESSION_OF_EDITOR = '0b0c6a3e-2f7e-4a55-9f1a-3b7d2c1e9a01';
const SESSION_OF_OTHER = '7d1f2b4c-5e6a-4b8c-9d0e-1f2a3b4c5d6e';
const mockOwners: Record<string, string> = {
  [SESSION_OF_EDITOR]: 'editor',
  [SESSION_OF_OTHER]: 'other',
};
const mockEnd = jest.fn<Promise<boolean>, unknown[]>(() => Promise.resolve(true));
jest.mock('@/features/next-auth/admin-mode/admin-sessions', () => ({
  findAdminSessionOwner: (id: string): Promise<string | undefined> =>
    Promise.resolve(mockOwners[id]),
  endAdminSession: (...input: unknown[]): Promise<boolean> => mockEnd(...input),
}));

const signedIn = (uuid: string, groupIds: number[], inAdminMode = true): unknown => ({
  user: {
    uuid,
    name: `Test ${uuid}`,
    group_ids: groupIds,
    ...(inAdminMode ? { admin_mode_until: 1_900_000_000 } : {}),
  },
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ending an admin session from the list', () => {
  it('ends one of the person’s own sessions, and the entry names the owner', async () => {
    mockSession.mockResolvedValue(signedIn('editor', [105]));
    await expect(endAdminSessionAction(SESSION_OF_EDITOR)).resolves.toEqual({ ok: true });
    expect(mockEnd).toHaveBeenCalledWith(SESSION_OF_EDITOR, 'revoked', undefined);
  });

  it('refuses somebody else’s session to whoever is no full admin', async () => {
    mockSession.mockResolvedValue(signedIn('editor', [105]));
    await expect(endAdminSessionAction(SESSION_OF_OTHER)).resolves.toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(mockEnd).not.toHaveBeenCalled();
  });

  it('lets a full admin end somebody else’s session, and the entry names the full admin', async () => {
    mockSession.mockResolvedValue(signedIn('admin', [541]));
    await expect(endAdminSessionAction(SESSION_OF_OTHER)).resolves.toEqual({ ok: true });
    const actor = mockEnd.mock.calls[0]?.[2] as { userId: string; roles: string[] } | undefined;
    expect(mockEnd.mock.calls[0]?.slice(0, 2)).toEqual([SESSION_OF_OTHER, 'revoked']);
    expect(actor?.userId).toBe('admin');
    expect(actor?.roles).toContain('full-admin');
  });

  it('refuses everybody without admin mode, a full admin too', async () => {
    mockSession.mockResolvedValue(signedIn('admin', [], false));
    await expect(endAdminSessionAction(SESSION_OF_OTHER)).resolves.toEqual({
      ok: false,
      reason: 'forbidden',
    });
    mockSession.mockResolvedValue(null);
    await expect(endAdminSessionAction(SESSION_OF_OTHER)).resolves.toMatchObject({ ok: false });
    expect(mockEnd).not.toHaveBeenCalled();
  });

  it('fails for an id that is no session', async () => {
    mockSession.mockResolvedValue(signedIn('admin', [541]));
    await expect(endAdminSessionAction('not-a-session')).resolves.toEqual({
      ok: false,
      reason: 'failed',
    });
    await expect(endAdminSessionAction('1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f')).resolves.toEqual({
      ok: false,
      reason: 'failed',
    });
    expect(mockEnd).not.toHaveBeenCalled();
  });
});
