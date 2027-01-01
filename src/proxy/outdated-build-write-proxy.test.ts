import { outdatedBuildWriteProxy } from '@/proxy/outdated-build-write-proxy';
import type { NextFetchEvent } from 'next/server';
import { NextRequest, NextResponse } from 'next/server';

const isNewerBuildServing = jest.fn();
jest.mock('@/lib/newest-build', () => ({
  isNewerBuildServing: (): unknown => isNewerBuildServing(),
  rolloutRefusalText: (): string => 'Es wurde nichts gespeichert',
}));

const passedOn = new NextResponse('saved', { status: 200 });
const proxy = outdatedBuildWriteProxy(() => passedOn);

const run = (method: string, path: string, canHandOver = true): Promise<Response> =>
  Promise.resolve(
    proxy(
      new NextRequest(`https://conveniat27.ch${path}`, {
        method,
        headers: canHandOver ? { 'x-can-hand-over': '1' } : {},
      }),
      {} as NextFetchEvent,
      NextResponse.next(),
    ),
  );

describe('outdatedBuildWriteProxy', () => {
  beforeEach(() => isNewerBuildServing.mockReset().mockResolvedValue(true));

  it.each([
    ['PATCH', '/api/generic-page/1'],
    ['POST', '/api/globals/header'],
    ['POST', '/api/form-submissions'],
    ['POST', '/api/mcp'],
  ])('hands %s %s over to the newest build', async (method, path) => {
    const response = await run(method, path);

    expect(response.status).toBe(503);
    expect(response.headers.get('x-accel-redirect')).toBe('@newest_build');
    await expect(response.json()).resolves.toEqual({
      errors: [{ message: 'Es wurde nichts gespeichert' }],
    });
  });

  it.each([
    ['GET', '/api/generic-page/1'],
    ['DELETE', '/api/generic-page/1'],
    ['POST', '/api/trpc/emergency.newAlert'],
    ['POST', '/api/auth/callback/cevi-db'],
    ['POST', '/app/chat'],
  ])('answers %s %s itself', async (method, path) => {
    await expect(run(method, path)).resolves.toBe(passedOn);
  });

  it('saves while no newer build serves', async () => {
    isNewerBuildServing.mockResolvedValue(false);
    await expect(run('PATCH', '/api/generic-page/1')).resolves.toBe(passedOn);
  });

  it('saves when the nginx in front cannot send the request on', async () => {
    await expect(run('PATCH', '/api/generic-page/1', false)).resolves.toBe(passedOn);
  });
});
