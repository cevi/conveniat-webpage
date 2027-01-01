jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://conveniat27.example' },
}));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({ warn: jest.fn(), error: jest.fn() }),
}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  Roles: { FullAdmin: 'full-admin' },
  hasAccessToThisUser: (): boolean => true,
}));
jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));

import * as route from '@/app/(payload)/api/flush-cache/route';
import { auth } from '@/utils/auth';
import { revalidateTag } from 'next/cache';

const flushFrom = (origin: string): Promise<Response> =>
  route.POST(
    new Request('https://conveniat27.example/api/flush-cache', {
      method: 'POST',
      headers: { origin },
    }),
  );

beforeEach(() => {
  jest.clearAllMocks();
  (auth as jest.Mock).mockResolvedValue({
    user: {
      uuid: '0123456789abcdef01234567',
      cevi_db_uuid: 4242,
      email: 'admin@cevi-uster.ch',
      name: 'Test Admin',
      group_ids: [541],
    },
  });
});

describe('/api/flush-cache', () => {
  it('answers no GET, so that a link cannot flush the cache', () => {
    expect(Object.keys(route)).toEqual(['POST']);
  });

  it('flushes the cache for a full admin on a page of this site', async () => {
    const response = await flushFrom('https://conveniat27.example');
    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('payload', 'max');
  });

  it('flushes nothing for a page of a sibling subdomain, with the login of a full admin', async () => {
    const response = await flushFrom('https://other.conveniat27.example');
    expect(response.status).toBe(403);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
