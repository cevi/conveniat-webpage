jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
const createMany = jest.fn();
const createAddresses = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: { createMany: (...input: unknown[]): unknown => createMany(...input) as unknown },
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
  flushAuditEvents,
  queueAuditEvent,
  recordFailOpen,
  requestOriginOf,
  uuidv7,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';

const read = (targetId: string): NewAuditEvent => ({
  actorId: 'u1',
  actorName: 'Lea Muster',
  actorRoles: [],
  channel: 'admin',
  area: 'access',
  action: 'opened',
  entity: 'collections/users',
  targetId,
  details: { note: 'typed by somebody', ids: ['u2', 'u3'] },
});

beforeEach(() => {
  jest.clearAllMocks();
  createMany.mockResolvedValue({ count: 1 });
  createAddresses.mockResolvedValue({ count: 1 });
});

describe('the entries of reads', () => {
  it('are written together, a moment later', async () => {
    queueAuditEvent(read('u2'));
    queueAuditEvent(read('u3'));
    expect(createMany).not.toHaveBeenCalled();
    await flushAuditEvents();
    expect(createMany).toHaveBeenCalledTimes(1);
    const [[batch]] = createMany.mock.calls as [[unknown]];
    expect(batch).toMatchObject({
      data: [{ targetId: 'u2' }, { targetId: 'u3' }],
    });
  });

  it('go to Loki at once, with their id and without the typed explanation', () => {
    queueAuditEvent(read('u2'));
    const [[message, attributes]] = copies.mock.calls as [[string, Record<string, unknown>]];
    expect(message).toBe('Audit event');
    expect(attributes).toMatchObject({
      'audit.action': 'opened',
      'audit.target_id': 'u2',
      'audit.ids': 'u2,u3',
      'user.id': 'u1',
    });
    expect(JSON.stringify(attributes)).not.toContain('typed by somebody');
  });

  it('are counted and logged when they cannot be written, and never thrown', async () => {
    createMany.mockRejectedValue(new Error('no database'));
    queueAuditEvent(read('u2'));
    await expect(flushAuditEvents()).resolves.toBeUndefined();
    expect(failures).toHaveBeenCalledWith(1, { area: 'access' });
    expect(loggedErrors).toHaveBeenCalledTimes(1);
  });
});

it('counts and logs an entry that could not be made, and lets the request go on', async () => {
  await expect(
    recordFailOpen('people', 'app/chat.getChatList', () => {
      throw new Error('no roles configured');
    }),
  ).resolves.toBeUndefined();
  expect(failures).toHaveBeenCalledWith(1, { area: 'people' });
  expect(loggedErrors).toHaveBeenCalledTimes(1);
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
    queueAuditEvent({ ...read('u2'), origin: { ip: '203.0.113.7', userAgent: 'Firefox' } });
    await flushAuditEvents();
    const [[batch]] = createMany.mock.calls as [[{ data: Record<string, unknown>[] }]];
    const [entry] = batch.data;
    expect(entry?.['details']).toMatchObject({
      origin: { network: '203.0.113.0/24', userAgent: 'Firefox' },
    });
    expect(JSON.stringify(entry)).not.toContain('203.0.113.7');
    expect(createAddresses).toHaveBeenCalledWith({
      data: [{ auditEventId: entry?.['id'], ip: '203.0.113.7' }],
    });
    const [[, attributes]] = copies.mock.calls as [[string, Record<string, unknown>]];
    expect(attributes['client.address']).toBe('203.0.113.7');
  });

  it('loses only the address when it cannot be kept', async () => {
    createAddresses.mockRejectedValue(new Error('no table'));
    queueAuditEvent({ ...read('u2'), origin: { ip: '203.0.113.7' } });
    await flushAuditEvents();
    expect(createMany).toHaveBeenCalledTimes(1);
    expect(failures).not.toHaveBeenCalled();
  });
});

it('gives every entry an id that starts with its time', () => {
  const id = uuidv7(Date.UTC(2027, 6, 24));
  expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  expect(Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16)).toBe(Date.UTC(2027, 6, 24));
});
