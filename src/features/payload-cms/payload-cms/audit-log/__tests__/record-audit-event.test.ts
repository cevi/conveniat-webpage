jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
const create = jest.fn();
const createAddresses = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: { create: (...input: unknown[]): unknown => create(...input) as unknown },
    auditAddress: {
      createMany: (...input: unknown[]): unknown => createAddresses(...input) as unknown,
    },
  },
}));
const loggedErrors = jest.fn();
const copies = jest.fn();
jest.mock('@/utils/server-logger', () => ({
  createLogger: (name: string): object => ({
    error: (...input: unknown[]): unknown => loggedErrors(...input) as unknown,
    warn: (): void => {},
    info: (...input: unknown[]): unknown =>
      (name === 'audit-log.event' ? copies(...input) : undefined) as unknown,
  }),
}));
const failures = jest.fn();
jest.mock('@/lib/telemetry/metrics', () => ({
  defineCounter: (): object => ({
    add: (...input: unknown[]): unknown => failures(...input) as unknown,
  }),
}));

import type { NewAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  recordAuditEvent,
  recordAuditEventIfPossible,
  requestOriginOf,
  uuidv7,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';

const opened = (targetId: string): NewAuditEvent => ({
  actorId: 'u1',
  actorName: 'Lea Muster',
  actorRoles: [],
  channel: 'admin',
  area: 'billing',
  action: 'opened',
  entity: 'collections/bill-participants',
  targetId,
  details: { note: 'typed by somebody', ids: ['p2', 'p3'] },
});

const writtenRow = (): Record<string, unknown> => {
  const [[{ data }]] = create.mock.calls as [[{ data: Record<string, unknown> }]];
  return data;
};

beforeEach(() => {
  jest.clearAllMocks();
  create.mockResolvedValue({});
  createAddresses.mockResolvedValue({ count: 1 });
});

describe('the copy in Loki', () => {
  it('goes out with the id of the row and without the typed explanation', async () => {
    const id = await recordAuditEvent(opened('p2'));
    const [[message, attributes]] = copies.mock.calls as [[string, Record<string, unknown>]];
    expect(message).toBe('Audit event');
    expect(attributes).toMatchObject({
      'audit.id': id,
      'audit.action': 'opened',
      'audit.target_id': 'p2',
      'audit.ids': 'p2,p3',
      'user.id': 'u1',
    });
    expect(writtenRow()['id']).toBe(id);
    expect(JSON.stringify(attributes)).not.toContain('typed by somebody');
  });

  it('goes out even when the table does not answer, which is counted and logged', async () => {
    create.mockRejectedValue(new Error('no database'));
    await expect(recordAuditEventIfPossible(opened('p2'))).resolves.toBeUndefined();
    expect(copies).toHaveBeenCalledTimes(1);
    expect(failures).toHaveBeenCalledWith(1, { area: 'billing' });
    expect(loggedErrors).toHaveBeenCalledTimes(1);
  });
});

describe('where a request came from', () => {
  it('is the address our proxy wrote last, and the browser', () => {
    const headers = new Headers({
      'x-forwarded-for': '10.0.0.1, 203.0.113.7',
      'user-agent': 'Firefox',
    });
    expect(requestOriginOf(headers)).toEqual({ ip: '203.0.113.7', userAgent: 'Firefox' });
    expect(requestOriginOf(new Headers())).toEqual({});
  });

  it('keeps the network in the entry and the full address apart, under the id of the entry', async () => {
    await recordAuditEvent({
      ...opened('p2'),
      origin: { ip: '203.0.113.7', userAgent: 'Firefox' },
    });
    const entry = writtenRow();
    expect(entry['details']).toMatchObject({
      origin: { network: '203.0.113.0/24', userAgent: 'Firefox' },
    });
    expect(JSON.stringify(entry)).not.toContain('203.0.113.7');
    expect(createAddresses).toHaveBeenCalledWith({
      data: [{ auditEventId: entry['id'], ip: '203.0.113.7' }],
    });
    const [[, attributes]] = copies.mock.calls as [[string, Record<string, unknown>]];
    expect(attributes['client.address']).toBe('203.0.113.7');
  });

  it('loses only the address when it cannot be kept', async () => {
    createAddresses.mockRejectedValue(new Error('no table'));
    await expect(
      recordAuditEvent({ ...opened('p2'), origin: { ip: '203.0.113.7' } }),
    ).resolves.toEqual(expect.any(String));
    expect(failures).not.toHaveBeenCalled();
  });
});

it('gives every entry an id that starts with its time', () => {
  const id = uuidv7(Date.UTC(2027, 6, 24));
  expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  expect(Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16)).toBe(Date.UTC(2027, 6, 24));
});
