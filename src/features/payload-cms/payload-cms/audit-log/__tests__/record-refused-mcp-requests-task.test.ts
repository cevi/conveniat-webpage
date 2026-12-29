const stored = new Map<string, number>();
jest.mock('@/lib/db/redis', () => ({
  redis: {
    hincrby: jest.fn((_key: string, field: string, by: number) => {
      stored.set(field, (stored.get(field) ?? 0) + by);
      return Promise.resolve(stored.get(field));
    }),
    hgetall: jest.fn(() =>
      Promise.resolve(Object.fromEntries([...stored].map(([field, n]) => [field, String(n)]))),
    ),
  },
}));
const recordAuditEvent = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/audit-log/record-audit-event', () => ({
  recordAuditEvent: (...input: unknown[]): unknown => recordAuditEvent(...input) as unknown,
}));
jest.mock('@/features/payload-cms/payload-cms/tasks/cleanup-stale-jobs', () => ({}));
jest.mock('payload', () => ({}));

import { recordRefusedMcpRequestsTask } from '@/features/payload-cms/payload-cms/audit-log/record-refused-mcp-requests-task';
import { countIfRefused } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-refused-requests';

const runTask = async (): Promise<unknown> =>
  (recordRefusedMcpRequestsTask.handler as () => Promise<unknown>)();

const refuse = async (authorization?: string, status = 401): Promise<void> => {
  const headers = new Headers(authorization === undefined ? {} : { authorization });
  const error = Object.assign(new Error('refused'), { status });
  await expect(countIfRefused({ headers }, () => Promise.reject(error))).rejects.toBe(error);
};

beforeEach(() => {
  stored.clear();
  recordAuditEvent.mockReset().mockResolvedValue({});
});

describe('the entry about MCP requests without a valid key', () => {
  it('is one for all of them, with how many there were of each kind', async () => {
    await refuse('Bearer wrong');
    await refuse('Bearer wrong');
    await refuse();
    await runTask();
    await runTask();
    expect(recordAuditEvent).toHaveBeenCalledTimes(1);
    expect(recordAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: null,
        action: 'mcp-refused',
        details: { refused: { missing: 1, wrong: 2 } },
      }),
    );
  });

  it('is not written when no request was refused', async () => {
    await countIfRefused({ headers: new Headers() }, () => Promise.resolve('key'));
    // the database being away says nothing about the key
    await refuse('Bearer valid', 500);
    await runTask();
    expect(recordAuditEvent).not.toHaveBeenCalled();
  });

  it('counts what comes while it is written for the next one', async () => {
    await refuse('Bearer wrong');
    recordAuditEvent.mockImplementationOnce(() => refuse());
    await runTask();
    await runTask();
    expect(recordAuditEvent.mock.calls).toEqual([
      [expect.objectContaining({ details: { refused: { missing: 0, wrong: 1 } } })],
      [expect.objectContaining({ details: { refused: { missing: 1, wrong: 0 } } })],
    ]);
  });

  it('is made up for later when the log cannot be written', async () => {
    await refuse('Bearer wrong');
    recordAuditEvent.mockRejectedValueOnce(new Error('no database'));
    await expect(runTask()).rejects.toThrow('no database');
    await runTask();
    expect(recordAuditEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({ details: { refused: { missing: 0, wrong: 1 } } }),
    );
  });
});
