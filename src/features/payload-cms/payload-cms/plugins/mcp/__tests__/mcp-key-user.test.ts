// Payload's entry point needs modules Jest cannot resolve; only the error is used here.
jest.mock('payload', () => ({
  UnauthorizedError: class extends Error {
    status = 401;
  },
}));

const mockIsUserBlocked = jest.fn<Promise<boolean>, unknown[]>(() => Promise.resolve(false));
jest.mock('@/features/next-auth/user-blocks/user-blocks', () => ({
  isUserBlocked: (...input: unknown[]): Promise<boolean> => mockIsUserBlocked(...input),
}));

import { withFullKeyUser } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-user';
import type { MCPAccessSettings } from '@payloadcms/plugin-mcp';
import type { PayloadRequest } from 'payload';

describe('withFullKeyUser', () => {
  it('runs the key as its user with the groups the populated user lacks', async () => {
    const storedUser = { id: 'user-1', fullName: 'Lea Muster', groups: [{ id: 4071 }] };
    const findByID = jest.fn().mockResolvedValue(storedUser);
    const request = { payload: { findByID } } as unknown as PayloadRequest;
    // what the plugin hands over: the user as `defaultPopulate` leaves it
    const settings = {
      user: { id: 'user-1', fullName: 'Lea Muster', collection: 'users', _strategy: 'mcp-api-key' },
      forms: { find: true },
    } as unknown as MCPAccessSettings;

    const result = await withFullKeyUser(request, settings);

    expect(result.user).toEqual({
      ...storedUser,
      collection: 'users',
      _strategy: 'mcp-api-key',
    });
    expect(result).toMatchObject({ forms: { find: true } });
  });
  it('refuses the key of somebody a full admin blocked', async () => {
    mockIsUserBlocked.mockResolvedValueOnce(true);
    const findByID = jest.fn().mockResolvedValue({ id: 'user-1', cevi_db_uuid: 4711 });
    const request = { payload: { findByID }, t: (key: string) => key } as unknown as PayloadRequest;
    const settings = { user: { id: 'user-1' } } as unknown as MCPAccessSettings;

    await expect(withFullKeyUser(request, settings)).rejects.toMatchObject({ status: 401 });
    expect(mockIsUserBlocked).toHaveBeenCalledWith(4711);
  });
});
