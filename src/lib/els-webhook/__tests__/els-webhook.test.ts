jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));

const mockEnvironment: {
  ELS_WEBHOOK_URL: string | undefined;
  ELS_WEBHOOK_TOKEN: string | undefined;
} = { ELS_WEBHOOK_URL: undefined, ELS_WEBHOOK_TOKEN: undefined };
jest.mock('@/config/environment-variables', () => ({
  get environmentVariables(): typeof mockEnvironment {
    return mockEnvironment;
  },
}));

const mockFlag = { enabled: false };
jest.mock('@/lib/read-feature-flags', () => ({
  readFeatureFlag: (): Promise<boolean> => Promise.resolve(mockFlag.enabled),
}));

jest.mock('@/lib/els-webhook/emergency-payload', () => ({
  readEmergencyPayload: (chatId: string): Promise<unknown> =>
    Promise.resolve(
      mockAlerts.has(chatId)
        ? { externalId: chatId, antworten: mockAlerts.get(chatId) }
        : undefined,
    ),
}));

// The factory builds the logger itself: `jest.mock` is hoisted above any const it would use.
jest.mock('@/utils/server-logger', () => {
  const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { createLogger: (): typeof logger => logger, __logger: logger };
});

/** One `EmergencyWebhook` row, as Postgres would hold it. */
interface Row {
  chatId: string;
  revision: number;
  sentRevision: number;
  attempts: number;
  nextAttemptAt: number;
  leaseUntil: number | undefined;
}

/** The alerts the chat table holds, with the answers given so far. */
const mockAlerts = new Map<string, string[]>();
const rows = new Map<string, Row>();

/**
 * Stands in for Postgres: the `EmergencyWebhook` table and the few statements the sender runs on
 * it, told apart by their text.
 */
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    $queryRaw: (strings: TemplateStringsArray): Promise<unknown[]> => {
      if (!strings.join('').includes('FOR UPDATE SKIP LOCKED')) return Promise.resolve([]);
      const now = Date.now();
      const due = [...rows.values()]
        .filter(
          (row) =>
            row.sentRevision < row.revision &&
            row.nextAttemptAt <= now &&
            (row.leaseUntil === undefined || row.leaseUntil < now),
        )
        .slice(0, 10);
      for (const row of due) row.leaseUntil = now + 60_000;
      return Promise.resolve(
        due.map(({ chatId, revision, attempts }) => ({ chatId, revision, attempts })),
      );
    },
    $executeRaw: (strings: TemplateStringsArray, ...values: unknown[]): Promise<number> => {
      const sql = strings.join('?');
      const row = rows.get(values.at(-1) as string);
      if (row === undefined) return Promise.resolve(0);
      if (sql.includes('GREATEST')) {
        const [revision] = values as [number];
        row.sentRevision = Math.max(row.sentRevision, revision);
        if (row.revision === revision) row.attempts = 0;
      } else {
        const [revision, attempts, , delaySeconds] = values as [number, number, number, number];
        if (row.revision === revision) {
          row.attempts = attempts;
          row.nextAttemptAt = Date.now() + delaySeconds * 1000;
        }
      }
      row.leaseUntil = undefined;
      return Promise.resolve(1);
    },
    emergencyWebhook: {
      updateMany: ({ where }: { where: { chatId: string } }): Promise<{ count: number }> => {
        const row = rows.get(where.chatId);
        if (row !== undefined) row.leaseUntil = undefined;
        return Promise.resolve({ count: row === undefined ? 0 : 1 });
      },
    },
  },
}));

import {
  MAX_ATTEMPTS,
  drainElsWebhook,
  queueAlertForEls,
  runElsWebhookMinute,
} from '@/lib/els-webhook/els-webhook';
import type { Prisma } from '@/lib/prisma/client';

const { __logger: logger } = jest.requireMock<{
  __logger: Record<'debug' | 'info' | 'warn' | 'error', jest.Mock>;
}>('@/utils/server-logger');

const TOKEN = 'a-token-of-at-least-thirty-two-characters';

/** A transaction that writes the upsert into the table, and can be made to fail. */
const createTransaction = (
  options: { failUpsert?: boolean } = {},
): { transaction: Prisma.TransactionClient; statements: string[] } => {
  const statements: string[] = [];
  const transaction = {
    $executeRaw: (strings: TemplateStringsArray): Promise<number> => {
      statements.push(strings.join(''));
      return Promise.resolve(0);
    },
    emergencyWebhook: {
      upsert: ({ where }: { where: { chatId: string } }): Promise<unknown> => {
        if (options.failUpsert === true) {
          return Promise.reject(new Error('relation "EmergencyWebhook" does not exist'));
        }
        const row = rows.get(where.chatId);
        if (row === undefined) {
          rows.set(where.chatId, {
            chatId: where.chatId,
            revision: 1,
            sentRevision: 0,
            attempts: 0,
            nextAttemptAt: Date.now(),
            leaseUntil: undefined,
          });
        } else {
          row.revision += 1;
          row.attempts = 0;
          row.nextAttemptAt = Date.now();
        }
        return Promise.resolve({});
      },
    },
  };
  return { transaction: transaction as unknown as Prisma.TransactionClient, statements };
};

/** Changes an alert the way a procedure does, and runs what it leaves for after the commit. */
const changeAlert = async (chatId: string, answers: string[] = []): Promise<void> => {
  mockAlerts.set(chatId, answers);
  const afterCommit: (() => void)[] = [];
  await queueAlertForEls(createTransaction().transaction, chatId, (callback) => {
    afterCommit.push(callback);
  });
  for (const callback of afterCommit) callback();
  await drainElsWebhook();
};

/** What the ELS answers, one status per request; 200 once the list is used up. */
let answers: number[] = [];
const fetchMock = jest.fn<Promise<Response>, [url: string, init: RequestInit]>(() =>
  Promise.resolve(
    new Response(JSON.stringify({ id: 1, ignoriert: [] }), { status: answers.shift() ?? 200 }),
  ),
);

/** The requests sent to the ELS, by path. */
const sent = (path: string): { body: unknown; init: RequestInit }[] =>
  fetchMock.mock.calls
    .filter(([url]) => url.endsWith(path))
    .map(([, init]) => ({ body: JSON.parse(init.body as string) as unknown, init }));

const advance = async (ms: number): Promise<void> => {
  jest.setSystemTime(Date.now() + ms);
  await drainElsWebhook();
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2027-07-28T14:03:12.480Z') });
  rows.clear();
  mockAlerts.clear();
  answers = [];
  fetchMock.mockClear();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  for (const method of Object.values(logger)) method.mockClear();
  mockFlag.enabled = true;
  mockEnvironment.ELS_WEBHOOK_URL = 'https://els.example.test/';
  mockEnvironment.ELS_WEBHOOK_TOKEN = TOKEN;
  const state = globalThis as unknown as Record<string, unknown>;
  delete state['elsWebhookState'];
  delete state['elsConnectionGapLogged'];
});

afterEach(() => {
  jest.useRealTimers();
});

describe('sending an alert to the ELS', () => {
  it('sends the alert right after it is raised, with the token', async () => {
    await changeAlert('chat-1');

    const [request] = sent('/api/v1/notrufe');
    expect(request?.body).toEqual({ externalId: 'chat-1', antworten: [] });
    expect(request?.init.headers).toEqual({
      authorization: `Bearer ${TOKEN}`,
      'content-type': 'application/json',
    });
    // a redirect could hand the token to another address
    expect(request?.init.redirect).toBe('error');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://els.example.test/api/v1/notrufe');
  });

  it('sends the whole alert again under the same id when an answer comes in', async () => {
    await changeAlert('chat-1');
    await changeAlert('chat-1', ['Unfall']);

    expect(sent('/api/v1/notrufe').map((request) => request.body)).toEqual([
      { externalId: 'chat-1', antworten: [] },
      { externalId: 'chat-1', antworten: ['Unfall'] },
    ]);
  });

  it('does not send an alert again that the ELS took', async () => {
    await changeAlert('chat-1');
    await advance(10 * 60_000);

    expect(sent('/api/v1/notrufe')).toHaveLength(1);
  });

  it('retries after 5, 15 and 30 seconds, then every minute, until the ELS takes it', async () => {
    answers = [503, 503, 503, 503];
    await changeAlert('chat-1');
    expect(sent('/api/v1/notrufe')).toHaveLength(1);

    await advance(4999);
    expect(sent('/api/v1/notrufe')).toHaveLength(1);
    await advance(1);
    expect(sent('/api/v1/notrufe')).toHaveLength(2);
    await advance(15_000);
    expect(sent('/api/v1/notrufe')).toHaveLength(3);
    await advance(30_000);
    expect(sent('/api/v1/notrufe')).toHaveLength(4);
    await advance(59_999);
    expect(sent('/api/v1/notrufe')).toHaveLength(4);
    await advance(1);
    expect(sent('/api/v1/notrufe')).toHaveLength(5);
    await advance(60 * 60_000);
    expect(sent('/api/v1/notrufe')).toHaveLength(5);

    // one line for the outage, one for its end, not one per attempt
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(
      'The ELS took an alert after failed attempts',
      expect.objectContaining({ 'chat.id': 'chat-1', 'els.attempts': 4 }),
    );
  });

  it('retries a timeout or a lost network like an ELS that is away', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new DOMException('', 'TimeoutError')));
    await changeAlert('chat-1');
    await advance(5000);

    expect(sent('/api/v1/notrufe')).toHaveLength(2);
    expect(rows.get('chat-1')?.sentRevision).toBe(1);
  });

  it('keeps trying for at least a day before it gives up', () => {
    expect(MAX_ATTEMPTS * 60_000).toBeGreaterThanOrEqual(24 * 60 * 60_000);
  });

  it('does not send again what the ELS refused as invalid', async () => {
    answers = [400];
    await changeAlert('chat-1');
    await advance(10 * 60_000);

    expect(sent('/api/v1/notrufe')).toHaveLength(1);
    expect(logger.error).toHaveBeenCalledWith(
      'The ELS refused an alert as invalid, not sending it again',
      { 'chat.id': 'chat-1', 'http.response.status_code': 400 },
    );
  });

  it('stops sending after the ELS refused the token, and keeps the alert for later', async () => {
    answers = [401];
    await changeAlert('chat-1');
    await advance(10 * 60_000);
    await runElsWebhookMinute();
    await changeAlert('chat-2');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(rows.get('chat-1')).toMatchObject({ sentRevision: 0, leaseUntil: undefined });
  });

  it('logs the field names the ELS ignored, never their values', async () => {
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(new Response(JSON.stringify({ id: 17, ignoriert: ['ausgeloest'] }))),
    );
    await changeAlert('chat-1');

    expect(logger.warn).toHaveBeenCalledWith(
      'The ELS took an alert but could not use some of its fields',
      { 'chat.id': 'chat-1', 'els.ignored_fields': 'ausgeloest' },
    );
    expect(sent('/api/v1/notrufe')).toHaveLength(1);
  });

  it('never fails the alert when the queue cannot be written', async () => {
    const { transaction, statements } = createTransaction({ failUpsert: true });
    const afterCommit = jest.fn();

    await expect(queueAlertForEls(transaction, 'chat-1', afterCommit)).resolves.toBeUndefined();

    // the savepoint leaves the alert's transaction usable
    expect(statements).toEqual(['SAVEPOINT els_webhook', 'ROLLBACK TO SAVEPOINT els_webhook']);
    expect(afterCommit).not.toHaveBeenCalled();
  });
});

describe('the sign of life', () => {
  it('is sent every minute, also without an alert', async () => {
    await runElsWebhookMinute();
    await runElsWebhookMinute();

    expect(sent('/api/v1/verbindung').map((request) => request.body)).toEqual([{}, {}]);
  });

  it('logs once that an ELS without the endpoint does not take it', async () => {
    answers = [404, 404, 404];
    await runElsWebhookMinute();
    await runElsWebhookMinute();
    await runElsWebhookMinute();

    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs an outage once, and its end', async () => {
    answers = [503, 503, 200];
    await runElsWebhookMinute();
    await runElsWebhookMinute();
    await runElsWebhookMinute();

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('The ELS answers the sign of life again');
  });
});

describe('while the webhook is off', () => {
  it('sends nothing, the sign of life included, and queues nothing', async () => {
    mockFlag.enabled = false;
    await changeAlert('chat-1');
    await runElsWebhookMinute();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(rows.size).toBe(0);
  });

  it('sends nothing without the token, and says so once', async () => {
    mockEnvironment.ELS_WEBHOOK_TOKEN = undefined;
    await changeAlert('chat-1');
    await runElsWebhookMinute();
    await runElsWebhookMinute();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), {
      'els.config_gap': 'token_missing',
    });
  });

  it('sends nothing to an address without HTTPS', async () => {
    mockEnvironment.ELS_WEBHOOK_URL = 'http://els.example.test';
    await changeAlert('chat-1');
    await runElsWebhookMinute();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
