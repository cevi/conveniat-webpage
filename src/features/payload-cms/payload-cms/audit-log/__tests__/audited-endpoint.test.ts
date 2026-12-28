const create = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: { create: (...input: unknown[]): unknown => create(...input) as unknown },
  },
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({ error: jest.fn() }),
}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  getRolesOfGroups: (): string[] => ['billing-team'],
  getUserGroups: (): object[] => [],
}));

import { auditedBillingEndpoints } from '@/features/payload-cms/payload-cms/audit-log/audited-endpoint';
import type { Endpoint, PayloadRequest } from 'payload';

const handler = jest.fn();
const access = jest.fn();

const wrap = (method: 'get' | 'post', path: string): Endpoint['handler'] => {
  const [endpoint] = auditedBillingEndpoints([{ path, method, handler }], {
    entity: 'collections/bill-participants',
    access,
    silent: ['/sync-status'],
    samples: ['/preview-pdf'],
  });
  if (endpoint === undefined) throw new Error('No endpoint');
  return endpoint.handler;
};

const requestTo = (path: string, body?: object): PayloadRequest => {
  const url = `https://example.org${path}`;
  const request = new Request(
    url,
    body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) },
  );
  return Object.assign(request, {
    user: { id: 'u1', fullName: 'Lea Muster' },
    searchParams: new URL(url).searchParams,
    routeParams: {},
    context: {},
  }) as unknown as PayloadRequest;
};

const entries = (): Record<string, unknown>[] =>
  create.mock.calls.map(([{ data }]: [{ data: Record<string, unknown> }]) => data);

beforeEach(() => {
  jest.clearAllMocks();
  create.mockResolvedValue({});
  access.mockReturnValue(true);
  handler.mockImplementation(() => Promise.resolve(new Response('names and amounts')));
});

describe('a download of billing data', () => {
  it('records an export', async () => {
    const response = await wrap('get', '/billing/export-csv')(requestTo('/billing/export-csv'));
    expect(await response.text()).toBe('names and amounts');
    expect(entries()).toEqual([
      expect.objectContaining({
        action: 'exported',
        actorId: 'u1',
        details: { operation: 'export-csv' },
      }),
    ]);
  });

  it('records whose bill was opened', async () => {
    await wrap('get', '/preview-pdf')(requestTo('/preview-pdf?participantId=b1'));
    expect(entries()[0]).toMatchObject({ action: 'opened', targetId: 'b1' });
  });

  it('hands out nothing when it cannot be recorded', async () => {
    create.mockRejectedValue(new Error('no database'));
    const response = await wrap('get', '/export-csv')(requestTo('/export-csv'));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('names and amounts');
  });

  it('records nothing when it was refused', async () => {
    handler.mockResolvedValue(new Response('', { status: 401 }));
    await wrap('get', '/export-csv')(requestTo('/export-csv'));
    expect(create).not.toHaveBeenCalled();
  });

  it('leaves out what hands out no personal data', async () => {
    await wrap('get', '/sync-status')(requestTo('/sync-status'));
    await wrap('get', '/preview-pdf')(requestTo('/preview-pdf'));
    expect(create).not.toHaveBeenCalled();
  });
});

describe('a billing action', () => {
  it('is recorded before it runs, and leaves the body to the handler', async () => {
    handler.mockImplementation(async (request: Request) => {
      expect(create).toHaveBeenCalledTimes(1);
      return Response.json(await request.json());
    });
    const body = { participantId: 'b1', action: 'mark-paid' };
    const response = await wrap('post', '/:id/action')(requestTo('/x/action', body));
    expect(await response.json()).toEqual(body);
    expect(entries()).toEqual([
      expect.objectContaining({
        action: 'billing-action',
        targetId: 'b1',
        outcome: 'done',
        details: { operation: 'mark-paid' },
      }),
    ]);
  });

  it('gets a second entry when it fails', async () => {
    handler.mockResolvedValue(new Response('', { status: 500 }));
    await wrap('post', '/send')(requestTo('/send', {}));
    expect(entries().map((entry) => entry['outcome'])).toEqual(['done', 'failed']);
  });

  it('does not run when it cannot be recorded', async () => {
    create.mockRejectedValue(new Error('no database'));
    const response = await wrap('post', '/send')(requestTo('/send', {}));
    expect(response.status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });

  it('is not recorded for somebody who may not do it', async () => {
    access.mockReturnValue(false);
    await wrap('post', '/send')(requestTo('/send', {}));
    expect(create).not.toHaveBeenCalled();
    expect(handler).toHaveBeenCalled();
  });
});
