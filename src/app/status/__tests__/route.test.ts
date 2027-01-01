import { markPayloadInitFailed } from '@/features/payload-cms/payload-cms/initialization/init-state';

const queryRaw = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: { $queryRaw: (...arguments_: unknown[]): unknown => queryRaw(...arguments_) },
}));
const announceBuild = jest.fn();
jest.mock('@/lib/newest-build', () => ({ announceBuild: (): unknown => announceBuild() }));
jest.mock('next/server', () => ({ connection: jest.fn().mockResolvedValue(void 0) }));

// a fresh module per test, so the latch of one test does not carry into the next
const probe = async (): Promise<Response> => {
  const { GET } = await import('@/app/status/route');
  return GET();
};

describe('GET /status', () => {
  beforeEach(() => {
    jest.resetModules();
    queryRaw.mockReset();
    announceBuild.mockReset();
    (globalThis as { __payloadInitFailed__?: boolean }).__payloadInitFailed__ = false;
  });

  it('answers ok while Payload is still initializing', async () => {
    queryRaw.mockResolvedValue([1]);

    const response = await probe();

    expect(response.status).toBe(200);
  });

  it('answers 503 once initializing Payload failed', async () => {
    queryRaw.mockResolvedValue([1]);
    markPayloadInitFailed();

    const response = await probe();

    expect(response.status).toBe(503);
  });

  it('answers 503 while Postgres cannot be reached', async () => {
    queryRaw.mockRejectedValue(new Error('connection refused'));

    const response = await probe();

    expect(response.status).toBe(503);
    // a release that never gets healthy must not take the saves of the one still running
    expect(announceBuild).not.toHaveBeenCalled();
  });

  it('keeps answering ok after a Postgres blip once it was reached', async () => {
    queryRaw.mockResolvedValue([1]);
    const { GET } = await import('@/app/status/route');

    const first = await GET();
    queryRaw.mockRejectedValue(new Error('connection refused'));
    const second = await GET();

    expect(first.status).toBe(200);
    await expect(first.json()).resolves.toEqual({ status: 'ok' });
    expect(second.status).toBe(200);
  });
});
