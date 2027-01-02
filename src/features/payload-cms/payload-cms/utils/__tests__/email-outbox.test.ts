const mockS3Send = jest.fn();
jest.mock('@/lib/s3', () => ({
  MAIL_ATTACHMENT_BUCKET_NAME: 'mail-attachments',
  s3Client: { send: (command: unknown): unknown => mockS3Send(command) },
}));
jest.mock('@aws-sdk/client-s3', () => ({
  PutObjectCommand: class {
    readonly kind = 'put';
    constructor(readonly input: { Key: string }) {}
  },
  GetObjectCommand: class {
    readonly kind = 'get';
    constructor(readonly input: { Key: string }) {}
  },
  DeleteObjectCommand: class {
    readonly kind = 'delete';
    constructor(readonly input: { Key: string }) {}
  },
}));
const mockRedis = { get: jest.fn(), set: jest.fn(), eval: jest.fn() };
jest.mock('@/lib/db/redis', () => ({
  redis: {
    get: (...arguments_: unknown[]): unknown => mockRedis.get(...arguments_),
    set: (...arguments_: unknown[]): unknown => mockRedis.set(...arguments_),
    eval: (...arguments_: unknown[]): unknown => mockRedis.eval(...arguments_),
  },
}));
const mockReserve = jest.fn();
jest.mock('@/lib/background-email-budget', () => ({
  reserveBackgroundEmail: (): unknown => mockReserve(),
}));
const mockSendTrackedEmail = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/send-tracked-email', () => ({
  sendTrackedEmail: (...arguments_: unknown[]): unknown => mockSendTrackedEmail(...arguments_),
}));

import {
  countQueuedAhead,
  createFormEmailRecord,
  deliverFormEmails,
  discardQueuedEmailsFor,
  drainEmailOutbox,
  queueBackgroundEmail,
  sendEmailByHand,
  sendFormEmail,
} from '@/features/payload-cms/payload-cms/utils/email-outbox';
import { backgroundWorkDone } from '@/lib/background-work';
import type { Payload } from 'payload';

type Row = Record<string, unknown> & { id: string };

interface Rule {
  equals?: unknown;
  not_equals?: unknown;
  exists?: boolean;
  less_than?: string;
  greater_than?: string;
}

type Condition = Record<string, Rule> | { or: Condition[] };

const matches = (row: Row, where: { and: Condition[] }): boolean =>
  where.and.every((condition) => {
    if (Array.isArray(condition['or'])) {
      return condition['or'].some((either) => matches(row, { and: [either] }));
    }
    return Object.entries(condition as Record<string, Rule>).every(([field, rule]) => {
      if (rule.less_than !== undefined) return String(row[field]) < rule.less_than;
      if (rule.greater_than !== undefined) return String(row[field]) > rule.greater_than;
      if (rule.exists !== undefined) return (row[field] !== undefined) === rule.exists;
      if (rule.not_equals !== undefined) return row[field] !== rule.not_equals;
      return row[field] === rule.equals;
    });
  });

/** The `outgoing-emails` collection, reduced to the queries the outbox makes. */
const payloadDouble = (rows: Row[] = []): { payload: Payload; rows: Row[] } => {
  const payload = {
    logger: { warn: jest.fn(), error: jest.fn() },
    create: ({ data }: { data: Record<string, unknown> }) => {
      const row = { id: `mail-${String(rows.length + 1)}`, ...data };
      rows.push(row);
      return Promise.resolve(row);
    },
    db: {
      // finds and writes in one step, and answers null when nothing matched
      updateOne: ({
        where,
        data,
      }: {
        where: { and: Condition[] };
        data: Record<string, unknown>;
      }) => {
        const row = rows.find((candidate) => matches(candidate, where));
        return Promise.resolve(row === undefined ? null : Object.assign(row, data));
      },
    },
    update: ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const row = rows.find((candidate) => candidate.id === id);
      Object.assign(row ?? {}, data);
      return Promise.resolve(row);
    },
    findByID: ({ id }: { id: string }) =>
      Promise.resolve(rows.find((candidate) => candidate.id === id)),
    find: ({ where, limit }: { where: { and: Condition[] }; limit: number }) =>
      Promise.resolve({ docs: rows.filter((row) => matches(row, where)).slice(0, limit) }),
    count: ({ where }: { where: { and: Condition[] } }) =>
      Promise.resolve({ totalDocs: rows.filter((row) => matches(row, where)).length }),
  } as unknown as Payload;
  return { payload, rows };
};

const queuedRow = (id: string, overrides: Record<string, unknown> = {}): Row => ({
  id,
  to: `${id}@example.com`,
  subject: 'Subject',
  text: 'Body',
  deliveryStatus: 'queued',
  queuedAttachments: [],
  ...overrides,
});

const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60 * 1000).toISOString();

const s3Calls = (kind: string): string[] =>
  (mockS3Send.mock.calls as [{ kind: string; input: { Key: string } }][])
    .filter(([command]) => command.kind === kind)
    .map(([command]) => command.input.Key);

beforeEach(() => {
  jest.clearAllMocks();
  mockRedis.get.mockResolvedValue(null);
  mockRedis.set.mockResolvedValue('OK');
  mockReserve.mockResolvedValue(true);
  mockS3Send.mockImplementation((command: { kind: string }) =>
    Promise.resolve(
      command.kind === 'get'
        ? {
            Body: {
              transformToByteArray: (): Promise<Uint8Array> =>
                Promise.resolve(new Uint8Array([1, 2])),
            },
          }
        : {},
    ),
  );
  // The real one writes the outcome onto the row it was given.
  mockSendTrackedEmail.mockResolvedValue({ success: true, outgoingEmailId: 'x' });
});

describe('queueBackgroundEmail', () => {
  it('stores the mail as queued with its attachments set aside, and sends nothing', async () => {
    const { payload, rows } = payloadDouble();

    const result = await queueBackgroundEmail(
      payload,
      {
        to: ['av@ceviuster.ch', 'stv@ceviuster.ch'],
        subject: 'Rechnung',
        text: 'Hallo',
        attachments: [{ filename: 'rechnung.pdf', content: Buffer.from('pdf') }],
      },
      'participant-1',
    );

    expect(result).toEqual({ success: true, outgoingEmailId: 'mail-1' });
    expect(mockSendTrackedEmail).not.toHaveBeenCalled();
    expect(rows[0]).toMatchObject({
      deliveryStatus: 'queued',
      to: 'av@ceviuster.ch, stv@ceviuster.ch',
      billParticipant: 'participant-1',
    });
    const [stored] = rows[0]?.['queuedAttachments'] as { filename: string; key: string }[];
    expect(stored?.filename).toBe('rechnung.pdf');
    expect(s3Calls('put')).toEqual([stored?.key]);
  });

  it('does not leave an attachment behind when the mail could not be stored', async () => {
    const { payload } = payloadDouble();
    (payload as unknown as { create: jest.Mock }).create = jest
      .fn()
      .mockRejectedValue(new Error('mongo down'));

    await expect(
      queueBackgroundEmail(payload, {
        to: 'a@example.com',
        subject: 's',
        attachments: [{ filename: 'a.pdf', content: Buffer.from('pdf') }],
      }),
    ).rejects.toThrow('mongo down');

    expect(s3Calls('delete')).toEqual(s3Calls('put'));
  });
});

describe('drainEmailOutbox', () => {
  it('sends until the hourly budget is used up and leaves the rest queued', async () => {
    const { payload, rows } = payloadDouble([queuedRow('a'), queuedRow('b'), queuedRow('c')]);
    mockReserve.mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValue(false);

    const summary = await drainEmailOutbox(payload, 50);

    expect(summary).toMatchObject({ sent: 2, failed: 0, budgetExhausted: true });
    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(2);
    expect(rows.map((row) => row['deliveryStatus'])).toEqual(['pending', 'pending', 'queued']);
  });

  it('sends the mail with the attachments it was queued with, then deletes them', async () => {
    const attachment = { filename: 'rechnung.pdf', key: 'folder/rechnung.pdf' };
    const { payload, rows } = payloadDouble([queuedRow('a', { queuedAttachments: [attachment] })]);
    mockSendTrackedEmail.mockImplementation(() => {
      Object.assign(rows[0] ?? {}, { deliveryStatus: 'success' });
      return Promise.resolve({ success: true, outgoingEmailId: 'a' });
    });

    await drainEmailOutbox(payload, 50);

    const call = mockSendTrackedEmail.mock.calls[0] as unknown[];
    const mail = call[1] as { to: string; attachments: { filename: string }[] };
    const existingId = call[4];
    expect(mail.to).toBe('a@example.com');
    expect(mail.attachments[0]?.filename).toBe('rechnung.pdf');
    // Sent on the row that was queued, so the list shows one mail, not two.
    expect(existingId).toBe('a');
    expect(s3Calls('delete')).toEqual(['folder/rechnung.pdf']);
    expect(rows[0]?.['queuedAttachments']).toEqual([]);
  });

  it('keeps the attachments of a sent mail whose result could not be recorded', async () => {
    const attachment = { filename: 'rechnung.pdf', key: 'folder/rechnung.pdf' };
    const { payload, rows } = payloadDouble([queuedRow('a', { queuedAttachments: [attachment] })]);

    // the server took it, but the row still says pending
    await drainEmailOutbox(payload, 50);

    expect(s3Calls('delete')).toEqual([]);
    expect(rows[0]?.['queuedAttachments']).toEqual([attachment]);
  });

  it('keeps the attachments of a mail the server refused, so it can be resent', async () => {
    const attachment = { filename: 'rechnung.pdf', key: 'folder/rechnung.pdf' };
    const { payload, rows } = payloadDouble([queuedRow('a', { queuedAttachments: [attachment] })]);
    mockSendTrackedEmail.mockResolvedValue({ success: false, outgoingEmailId: 'a', error: 'no' });

    const summary = await drainEmailOutbox(payload, 50);

    expect(summary).toMatchObject({ sent: 0, failed: 1 });
    expect(s3Calls('delete')).toEqual([]);
    expect(rows[0]?.['queuedAttachments']).toEqual([attachment]);
    // Not back to `queued` for any other refusal: the next run must not send it a second time.
    expect(rows[0]?.['deliveryStatus']).not.toBe('queued');
  });

  it('queues a mail the server refused for its limit again, and holds the queue', async () => {
    const attachment = { filename: 'rechnung.pdf', key: 'folder/rechnung.pdf' };
    const { payload, rows } = payloadDouble([
      queuedRow('a', { queuedAttachments: [attachment] }),
      queuedRow('b'),
    ]);
    // The real one writes `queued` back onto the row when it was told to defer.
    mockSendTrackedEmail.mockImplementation(
      (_payload: unknown, _mail: unknown, ...rest: unknown[]) => {
        const row = rows.find((candidate) => candidate.id === rest[2]);
        if (row !== undefined) row['deliveryStatus'] = 'queued';
        return Promise.resolve({
          success: false,
          outgoingEmailId: 'a',
          error: 'limit',
          serverUnavailable: true,
          queued: true,
        });
      },
    );

    const summary = await drainEmailOutbox(payload, 50);

    expect(summary).toMatchObject({ sent: 0, failed: 0, serverUnavailable: true });
    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(1);
    // asked to defer such a refusal rather than fail the mail
    expect((mockSendTrackedEmail.mock.calls[0] as unknown[])[5]).toBe(true);
    expect(rows.map((row) => row['deliveryStatus'])).toEqual(['queued', 'queued']);
    expect(rows[0]?.['queuedAttachments']).toEqual([attachment]);
    expect(mockRedis.set).toHaveBeenCalledWith('email:outbox-hold', '1', 'PX', expect.any(Number));
  });

  it('goes on with the next mail when the server put off only this one', async () => {
    const { payload } = payloadDouble([queuedRow('a'), queuedRow('b')]);
    mockSendTrackedEmail.mockResolvedValueOnce({
      success: false,
      outgoingEmailId: 'a',
      error: '450 greylisted',
      queued: true,
    });

    const summary = await drainEmailOutbox(payload, 50);

    expect(summary).toMatchObject({ sent: 1, failed: 0, postponed: 1 });
    expect(mockRedis.set).not.toHaveBeenCalledWith(
      'email:outbox-hold',
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it('leaves a mail alone that was tried a moment ago', async () => {
    const { payload } = payloadDouble([
      queuedRow('just-tried', { smtpReceivedAt: minutesAgo(2) }),
      queuedRow('tried-earlier', { smtpReceivedAt: minutesAgo(15) }),
      queuedRow('new'),
    ]);

    await drainEmailOutbox(payload, 50);

    expect(mockSendTrackedEmail.mock.calls.map((call) => (call as unknown[])[4])).toEqual([
      'tried-earlier',
      'new',
    ]);
  });

  it('counts a mail as failed that was given up while the server is down', async () => {
    const { payload } = payloadDouble([queuedRow('a'), queuedRow('b')]);
    mockSendTrackedEmail.mockResolvedValue({
      success: false,
      outgoingEmailId: 'a',
      error: 'connect ECONNREFUSED',
      serverUnavailable: true,
    });

    const summary = await drainEmailOutbox(payload, 50);

    expect(summary).toMatchObject({ sent: 0, failed: 1, serverUnavailable: true });
    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(1);
  });

  it('sends nothing while the queue holds after such a refusal', async () => {
    const { payload, rows } = payloadDouble([queuedRow('a')]);
    mockRedis.get.mockResolvedValue('1');

    const summary = await drainEmailOutbox(payload, 50);

    expect(summary).toMatchObject({ sent: 0, held: true });
    expect(mockSendTrackedEmail).not.toHaveBeenCalled();
    expect(mockReserve).not.toHaveBeenCalled();
    expect(rows[0]?.['deliveryStatus']).toBe('queued');
  });

  it('lets the mails of a form out before everything else', async () => {
    const { payload } = payloadDouble([
      queuedRow('bill', { billParticipant: 'p1' }),
      queuedRow('report'),
      queuedRow('confirmation', { formSubmission: 'submission-1' }),
    ]);
    mockReserve.mockResolvedValueOnce(true).mockResolvedValue(false);

    await drainEmailOutbox(payload, 50);

    const [, mail, submission] = mockSendTrackedEmail.mock.calls[0] as [
      unknown,
      { to: string },
      string,
    ];
    expect(mail.to).toBe('confirmation@example.com');
    // so the submission records the delivery too
    expect(submission).toBe('submission-1');
  });

  it('sends a queued form mail with the reply address and copies it was written with', async () => {
    const { payload } = payloadDouble([
      queuedRow('contact', {
        formSubmission: 'submission-1',
        queuedHeaders: { replyTo: 'eltern@example.com', cc: ['kernteam@example.com'] },
      }),
    ]);

    await drainEmailOutbox(payload, 50);

    const [, mail] = mockSendTrackedEmail.mock.calls[0] as [unknown, Record<string, unknown>];
    expect(mail).toMatchObject({ replyTo: 'eltern@example.com', cc: ['kernteam@example.com'] });
  });

  it('lets what was sent by hand out after the forms and before scheduled mail', async () => {
    const { payload } = payloadDouble([
      queuedRow('daily-bill', { billParticipant: 'p1' }),
      queuedRow('report'),
      queuedRow('bill-by-hand', { billParticipant: 'p2', queuedByHand: true }),
      queuedRow('form', { formSubmission: 'submission-1' }),
    ]);

    await drainEmailOutbox(payload, 50);

    expect(mockSendTrackedEmail.mock.calls.map((call) => (call as unknown[])[4])).toEqual([
      'form',
      'bill-by-hand',
      'report',
      'daily-bill',
    ]);
  });

  it('does not send a mail somebody resent since it read the queue', async () => {
    const { payload, rows } = payloadDouble([queuedRow('a'), queuedRow('b')]);
    mockSendTrackedEmail.mockImplementationOnce(() => {
      Object.assign(rows[1] ?? {}, { deliveryStatus: 'pending' });
      return Promise.resolve({ success: true, outgoingEmailId: 'a' });
    });

    const summary = await drainEmailOutbox(payload, 50);

    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(1);
    expect(summary).toMatchObject({ sent: 1, failed: 0 });
  });

  it('lets reminders and reports out before the bills', async () => {
    const { payload } = payloadDouble([
      queuedRow('bill-1', { billParticipant: 'p1' }),
      queuedRow('bill-2', { billParticipant: 'p2' }),
      queuedRow('report'),
    ]);
    mockReserve.mockResolvedValueOnce(true).mockResolvedValue(false);

    await drainEmailOutbox(payload, 50);

    const [, mail] = mockSendTrackedEmail.mock.calls[0] as [unknown, { to: string }];
    expect(mail.to).toBe('report@example.com');
  });

  it('discards a mail that is no longer wanted, without spending budget on it', async () => {
    const { payload, rows } = payloadDouble([queuedRow('old'), queuedRow('current')]);

    const summary = await drainEmailOutbox(payload, 50, {
      staleReason: (email) =>
        Promise.resolve(email.id === 'old' ? 'the registration is now "removed"' : undefined),
    });

    expect(summary).toMatchObject({ sent: 1, discarded: 1 });
    expect(mockReserve).toHaveBeenCalledTimes(1);
    expect(rows[0]?.['deliveryStatus']).toBe('error');
    expect(JSON.stringify(rows[0]?.['smtpResults'])).toContain('removed');
  });

  it('queues a form mail again whose send was cut off, and sends it first', async () => {
    const cutOff = { deliveryStatus: 'pending', formSubmission: 's1', queuedHeaders: {} };
    const { payload, rows } = payloadDouble([
      queuedRow('bill', { billParticipant: 'p1' }),
      queuedRow('abandoned', { ...cutOff, updatedAt: minutesAgo(45) }),
      queuedRow('sending', { ...cutOff, updatedAt: minutesAgo(2) }),
      queuedRow('last-week', { ...cutOff, updatedAt: minutesAgo(7 * 24 * 60) }),
      queuedRow('pending-bill', {
        deliveryStatus: 'pending',
        billParticipant: 'p2',
        updatedAt: minutesAgo(45),
      }),
    ]);

    const summary = await drainEmailOutbox(payload, 10);

    expect(summary).toMatchObject({ requeued: 1, sent: 2 });
    const sentTo = (mockSendTrackedEmail.mock.calls as [unknown, { to: string }][]).map(
      ([, email]) => email.to,
    );
    expect(sentTo).toEqual(['abandoned@example.com', 'bill@example.com']);
    // still on its way, too old to be useful, and a bill that must not go twice
    for (const id of ['sending', 'last-week', 'pending-bill']) {
      expect(rows.find((row) => row.id === id)?.['deliveryStatus']).toBe('pending');
    }
  });

  it('leaves a form mail alone that was recorded as sent since the queue looked for it', async () => {
    const { payload, rows } = payloadDouble([
      queuedRow('late', {
        deliveryStatus: 'pending',
        formSubmission: 's1',
        queuedHeaders: {},
        updatedAt: minutesAgo(45),
      }),
    ]);
    const find = payload.find.bind(payload);
    jest.spyOn(payload, 'find').mockImplementationOnce(async (options) => {
      const found = await find(options);
      Object.assign(rows[0] ?? {}, { deliveryStatus: 'success' });
      return found;
    });

    await drainEmailOutbox(payload, 10);

    expect(rows[0]?.['deliveryStatus']).toBe('success');
    expect(mockSendTrackedEmail).not.toHaveBeenCalled();
  });

  it('does nothing while the other replica is draining', async () => {
    const { payload, rows } = payloadDouble([queuedRow('a')]);
    mockRedis.set.mockResolvedValue(null);

    const summary = await drainEmailOutbox(payload, 50);

    expect(summary).toMatchObject({ sent: 0, duplicate: true });
    expect(mockSendTrackedEmail).not.toHaveBeenCalled();
    expect(rows[0]?.['deliveryStatus']).toBe('queued');
  });
});

describe('sendFormEmail', () => {
  const confirmation = {
    to: 'eltern@example.com',
    replyTo: 'kernteam@example.com',
    subject: 'Bestätigung',
    html: '<p>Danke</p>',
    attachments: [
      { filename: 'plan.pdf', content: Buffer.from([1]), contentType: 'application/pdf' },
    ],
  };

  it('sends the mail right away', async () => {
    const { payload } = payloadDouble([queuedRow('mail-1')]);

    const result = await sendFormEmail(payload, confirmation, 'submission-1', 'mail-1');

    expect(result.success).toBe(true);
    const call = mockSendTrackedEmail.mock.calls[0] as unknown[];
    expect(call.slice(1, 5)).toEqual([confirmation, 'submission-1', undefined, 'mail-1']);
    expect(mockRedis.set).not.toHaveBeenCalled();
  });

  it('writes the row with what the queue needs to send it, before the mail goes out', async () => {
    const { payload, rows } = payloadDouble();

    const id = await createFormEmailRecord(payload, confirmation, 'submission-1');

    expect(rows).toEqual([
      expect.objectContaining({
        id,
        to: 'eltern@example.com',
        subject: 'Bestätigung',
        html: '<p>Danke</p>',
        formSubmission: 'submission-1',
        deliveryStatus: 'queued',
        queuedHeaders: { replyTo: 'kernteam@example.com' },
        queuedAttachments: [expect.objectContaining({ filename: 'plan.pdf' })],
      }),
    ]);
    expect(s3Calls('put')).toEqual([expect.stringMatching(/\/plan\.pdf$/)]);
    expect(mockSendTrackedEmail).not.toHaveBeenCalled();
  });

  it('reports a mail as sent when its set-aside attachments could not be released', async () => {
    const { payload } = payloadDouble([queuedRow('mail-1')]);
    jest.spyOn(payload, 'findByID').mockRejectedValue(new Error('database is down'));

    const result = await sendFormEmail(payload, confirmation, 'submission-1', 'mail-1');

    expect(result.success).toBe(true);
  });

  it('deletes the set-aside attachments once the mail of such a row has left', async () => {
    const { payload, rows } = payloadDouble();
    const id = await createFormEmailRecord(payload, confirmation, 'submission-1');
    mockSendTrackedEmail.mockImplementation(() => {
      Object.assign(rows[0] ?? {}, { deliveryStatus: 'success' });
      return Promise.resolve({ success: true, outgoingEmailId: id });
    });

    await sendFormEmail(payload, confirmation, 'submission-1', id);

    // the row already holds what the queue needs, so a refusal only queues it
    expect((mockSendTrackedEmail.mock.calls[0] as unknown[])[5]).toBe(true);
    expect(s3Calls('delete')).toEqual(s3Calls('put'));
    expect(rows[0]?.['queuedAttachments']).toEqual([]);
  });

  it('keeps the attachments while the row does not say the mail has left', async () => {
    const { payload, rows } = payloadDouble();
    const id = await createFormEmailRecord(payload, confirmation, 'submission-1');

    // sent, but the result could not be written onto the row
    await sendFormEmail(payload, confirmation, 'submission-1', id);

    expect(s3Calls('delete')).toEqual([]);
    expect(rows[0]?.['queuedAttachments']).toHaveLength(1);
  });

  it('leaves a mail the queue is already sending to the queue', async () => {
    const { payload } = payloadDouble([queuedRow('mail-1', { deliveryStatus: 'pending' })]);

    const result = await sendFormEmail(payload, confirmation, 'submission-1', 'mail-1');

    expect(result.success).toBe(true);
    expect(mockSendTrackedEmail).not.toHaveBeenCalled();
  });

  it('sets two attachments of the same name aside as two files', async () => {
    const { payload } = payloadDouble();
    const twoScans = {
      ...confirmation,
      attachments: [
        { filename: 'scan.pdf', content: Buffer.from([1]) },
        { filename: 'scan.pdf', content: Buffer.from([2]) },
      ],
    };

    await createFormEmailRecord(payload, twoScans, 'submission-1');

    expect(new Set(s3Calls('put')).size).toBe(2);
  });

  it('keeps what a refused mail needs to be sent from the queue, and holds the queue', async () => {
    const { payload } = payloadDouble();
    mockSendTrackedEmail.mockResolvedValue({
      success: false,
      outgoingEmailId: 'mail-1',
      error: 'limit',
      serverUnavailable: true,
    });

    // without a row written beforehand
    await sendFormEmail(payload, confirmation, 'submission-1');

    // what the queue needs is written with the refusal, in the same update
    const keep = (mockSendTrackedEmail.mock.calls[0] as unknown[])[5] as () => Promise<unknown>;
    expect(await keep()).toEqual({
      queuedAttachments: [
        expect.objectContaining({ filename: 'plan.pdf', contentType: 'application/pdf' }),
      ],
      queuedHeaders: { replyTo: 'kernteam@example.com' },
    });
    expect(s3Calls('put')).toEqual([expect.stringMatching(/\/plan\.pdf$/)]);
    expect(mockRedis.set).toHaveBeenCalledWith('email:outbox-hold', '1', 'PX', expect.any(Number));
  });
});

describe('deliverFormEmails', () => {
  const mails = ['a@example.com', 'b@example.com'].map((to) => ({ to, subject: 'Danke' }));

  it('answers once the mails are stored, and a shutdown waits until they have left', async () => {
    const { payload, rows } = payloadDouble();
    let finishSend: (() => void) | undefined;
    mockSendTrackedEmail.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSend = (): void => resolve({ success: true, outgoingEmailId: 'mail-1' });
        }),
    );

    await deliverFormEmails(payload, mails, 'submission-1');
    await new Promise((resolve) => setImmediate(resolve));

    // the second one is still in the queue, which sends it should this process stop now
    expect(rows.map((row) => row['deliveryStatus'])).toEqual(['pending', 'queued']);

    let isDone = false;
    const done = backgroundWorkDone().then(() => {
      isDone = true;
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(isDone).toBe(false);

    finishSend?.();
    await done;
    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(2);
  });

  it('sends each mail once when the queue takes the second while the first is sent', async () => {
    const { payload, rows } = payloadDouble();
    let finishSend: (() => void) | undefined;
    mockSendTrackedEmail.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSend = (): void => resolve({ success: true, outgoingEmailId: 'mail-1' });
        }),
    );

    await deliverFormEmails(payload, mails, 'submission-1');
    await new Promise((resolve) => setImmediate(resolve));
    const summary = await drainEmailOutbox(payload, 50);
    expect(summary).toMatchObject({ sent: 1 });
    expect(rows.map((row) => row['deliveryStatus'])).toEqual(['pending', 'pending']);

    finishSend?.();
    await backgroundWorkDone();
    const sentTo = (mockSendTrackedEmail.mock.calls as [unknown, { to: string }][]).map(
      ([, email]) => email.to,
    );
    expect(sentTo).toEqual(['a@example.com', 'b@example.com']);
  });

  it('still sends a mail that could not be stored, and the ones after a failed send', async () => {
    const { payload } = payloadDouble();
    jest.spyOn(payload, 'create').mockRejectedValueOnce(new Error('database is down'));
    mockSendTrackedEmail.mockRejectedValueOnce(new Error('database is down'));

    await deliverFormEmails(payload, mails, 'submission-1');
    await backgroundWorkDone();

    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(2);
  });
});

describe('sendEmailByHand', () => {
  const bill = {
    to: 'eltern@example.com',
    subject: 'Rechnung',
    attachments: [{ filename: 'rechnung.pdf', content: Buffer.from([1]) }],
  };
  const refuse = async (beforeQueued?: () => Promise<void>): Promise<() => Promise<unknown>> => {
    mockSendTrackedEmail.mockResolvedValue({
      success: false,
      outgoingEmailId: 'mail-1',
      serverUnavailable: true,
    });
    await sendEmailByHand(payloadDouble().payload, bill, {
      billParticipantId: 'p1',
      ...(beforeQueued === undefined ? {} : { beforeQueued }),
    });
    return (mockSendTrackedEmail.mock.calls[0] as unknown[])[5] as () => Promise<unknown>;
  };

  it('keeps the PDF, marks the mail as sent by hand and holds the queue on a refusal', async () => {
    const beforeQueued = jest.fn(() => Promise.resolve());

    const keep = await refuse(beforeQueued);

    expect(await keep()).toMatchObject({
      queuedByHand: true,
      queuedAttachments: [expect.objectContaining({ filename: 'rechnung.pdf' })],
    });
    expect(beforeQueued).toHaveBeenCalledTimes(1);
    expect(mockRedis.set).toHaveBeenCalledWith('email:outbox-hold', '1', 'PX', expect.any(Number));
  });

  it('leaves no PDF behind when the bill must not wait', async () => {
    const keep = await refuse(() => Promise.reject(new Error('paid')));

    await expect(keep()).rejects.toThrow('paid');
    expect(s3Calls('delete')).toEqual(s3Calls('put'));
  });
});

describe('discardQueuedEmailsFor', () => {
  it('takes the queued mails of one registration out of the queue and leaves the others', async () => {
    const { payload, rows } = payloadDouble([
      queuedRow('a', { billParticipant: 'p1' }),
      queuedRow('b', { billParticipant: 'p2' }),
      queuedRow('c', { billParticipant: 'p1', deliveryStatus: 'success' }),
    ]);

    await discardQueuedEmailsFor(payload, 'p1', 'replaced');

    expect(rows.map((row) => row['deliveryStatus'])).toEqual(['error', 'queued', 'success']);
  });
});

describe('countQueuedAhead', () => {
  it('counts what the queue sends first: every waiting form mail, and the older bills', async () => {
    const { payload } = payloadDouble([
      queuedRow('form', { formSubmission: 'submission-1', createdAt: '2026-11-16T11:00:00.000Z' }),
      queuedRow('report', { createdAt: '2026-11-16T10:30:00.000Z' }),
      queuedRow('older-bill', { billParticipant: 'p-1', createdAt: '2026-11-16T09:00:00.000Z' }),
      queuedRow('newer-bill', { billParticipant: 'p-3', createdAt: '2026-11-16T10:00:00.000Z' }),
      queuedRow('sent-bill', {
        billParticipant: 'p-4',
        deliveryStatus: 'success',
        createdAt: '2026-11-16T08:00:00.000Z',
      }),
    ]);

    await expect(
      countQueuedAhead(payload, {
        billParticipant: 'p-2',
        createdAt: '2026-11-16T09:30:00.000Z',
      }),
    ).resolves.toBe(3);
  });

  it('puts a form mail behind older form mails only', async () => {
    const { payload } = payloadDouble([
      queuedRow('older-form', {
        formSubmission: 'submission-1',
        createdAt: '2026-11-16T09:00:00.000Z',
      }),
      queuedRow('bill', { billParticipant: 'p-1', createdAt: '2026-11-16T08:00:00.000Z' }),
    ]);

    await expect(
      countQueuedAhead(payload, {
        formSubmission: 'submission-2',
        createdAt: '2026-11-16T10:00:00.000Z',
      }),
    ).resolves.toBe(1);
  });

  it('puts a bill sent by hand ahead of the scheduled mails', async () => {
    const { payload } = payloadDouble([
      queuedRow('form', { formSubmission: 'submission-1', createdAt: '2026-11-16T11:00:00.000Z' }),
      queuedRow('report', { createdAt: '2026-11-16T08:00:00.000Z' }),
      queuedRow('daily-bill', { billParticipant: 'p-1', createdAt: '2026-11-16T08:00:00.000Z' }),
    ]);

    await expect(
      countQueuedAhead(payload, {
        billParticipant: 'p-2',
        queuedByHand: true,
        createdAt: '2026-11-16T10:00:00.000Z',
      }),
    ).resolves.toBe(1);
  });
});
