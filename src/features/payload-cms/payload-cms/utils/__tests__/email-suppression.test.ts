jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { SMTP_USER: 'noreply@cevi.tools' },
}));

// Sorted sets only: member to score, per key.
const mockRedisStore = new Map<string, Map<string, number>>();
const mockRedisFailure: { error?: Error } = {};
const mockRedisCall = <T>(run: () => T): Promise<T> =>
  mockRedisFailure.error === undefined
    ? Promise.resolve(run())
    : Promise.reject(mockRedisFailure.error);
jest.mock('@/lib/db/redis', () => ({
  redis: {
    exists: (key: string): Promise<number> =>
      mockRedisCall(() => (mockRedisStore.has(key) ? 1 : 0)),
    zadd: (key: string, score: number, member: string): Promise<unknown> =>
      mockRedisCall(() => {
        const set = mockRedisStore.get(key) ?? new Map<string, number>();
        mockRedisStore.set(key, set.set(member, score));
      }),
    zrem: (key: string, member: string): Promise<unknown> =>
      mockRedisCall(() => mockRedisStore.get(key)?.delete(member)),
    zscore: (key: string, member: string): Promise<string | null> =>
      mockRedisCall(() => {
        const score = mockRedisStore.get(key)?.get(member);
        return score === undefined ? null : String(score);
      }),
    zrange: (key: string): Promise<string[]> =>
      mockRedisCall(() =>
        [...(mockRedisStore.get(key) ?? [])].flatMap(([member, score]) => [member, String(score)]),
      ),
    zremrangebyrank: (key: string, start: number, stop: number): Promise<unknown> =>
      mockRedisCall(() => {
        const set = mockRedisStore.get(key);
        if (set === undefined) return;
        const ranked = [...set].toSorted((a, b) => a[1] - b[1]).map(([member]) => member);
        const end = stop < 0 ? ranked.length + stop : stop;
        for (const member of ranked.slice(start, end + 1)) set.delete(member);
      }),
    expire: (): Promise<unknown> => mockRedisCall(() => 1),
  },
}));

import { updateTrackingRecords } from '@/features/payload-cms/payload-cms/tasks/fetch-smtp-bounces/db';
import { sendTrackedEmail } from '@/features/payload-cms/payload-cms/utils/send-tracked-email';
import type { Payload } from 'payload';

// A report is only taken for one about a mail when it quotes the Message-ID of that mail.
const MESSAGE_ID = '<4f0c2c1e-7a0b-4a51-9d0c-2f6f3f0a9b11@cevi.tools>';
const RAW_REPORT = `Message-ID: ${MESSAGE_ID}`;

type Row = Record<string, unknown> & { id: string };

interface World {
  payload: Payload;
  mails: Row[];
  suppressions: Row[];
  sendEmail: jest.Mock;
}

/** The two collections a send and a bounce touch, reduced to the queries made on them. */
const world = (suppressed: string[] = []): World => {
  const mails: Row[] = [];
  const suppressions: Row[] = suppressed.map((email, index) => ({ id: `s-${index}`, email }));
  const rowsOf = (collection: string): Row[] =>
    collection === 'email-suppressions' ? suppressions : mails;
  const sendEmail = jest.fn().mockResolvedValue({ accepted: [], messageId: MESSAGE_ID });

  const payload = {
    logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    sendEmail,
    create: ({ collection, data }: { collection: string; data: Record<string, unknown> }) => {
      const rows = rowsOf(collection);
      const row = { id: `${collection}-${rows.length + 1}`, ...data };
      rows.push(row);
      return Promise.resolve(row);
    },
    findByID: ({ collection, id }: { collection: string; id: string }) => {
      const row = rowsOf(collection).find((candidate) => candidate.id === id);
      return row === undefined
        ? Promise.reject(Object.assign(new Error('Not Found'), { status: 404 }))
        : Promise.resolve(row);
    },
    update: ({
      collection,
      id,
      data,
    }: {
      collection: string;
      id: string;
      data: Record<string, unknown>;
    }) => {
      Object.assign(rowsOf(collection).find((candidate) => candidate.id === id) ?? {}, data);
      return Promise.resolve({});
    },
    find: ({ where }: { where: { email: { in?: string[]; equals?: string } } }) =>
      Promise.resolve({
        docs: suppressions.filter((row) =>
          (where.email.in ?? [where.email.equals]).includes(row['email'] as string),
        ),
      }),
    delete: ({ id }: { id: string }) => {
      suppressions.splice(
        suppressions.findIndex((row) => row.id === id),
        1,
      );
      return Promise.resolve({});
    },
  } as unknown as Payload;

  return { payload, mails, suppressions, sendEmail };
};

/** Sends one mail and reads the notification that comes back for one of its recipients. */
const bounceFrom = async (
  to: string,
  bounce: { email: string; action: string; status: string },
): Promise<World> => {
  const state = world();
  const { outgoingEmailId } = await sendTrackedEmail(state.payload, { to, subject: 'Rechnung' });
  await updateTrackingRecords(
    state.payload,
    outgoingEmailId,
    false,
    `Action: ${bounce.action}`,
    RAW_REPORT,
    [bounce],
  );
  return state;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const START = Date.parse('2027-03-01T08:00:00Z');

/** Sends a mail to one address on a given day, without any report coming back yet. */
const sendOnDay = async (state: World, day: number, to = 'avp@example.com'): Promise<string> => {
  jest.setSystemTime(START + day * DAY_MS);
  const { outgoingEmailId } = await sendTrackedEmail(state.payload, { to, subject: 'Erinnerung' });
  return outgoingEmailId;
};

const reportOn = async (
  state: World,
  outgoingEmailId: string,
  report: { action: string; status: string },
  to = 'avp@example.com',
  quotedQueueId = '',
): Promise<void> => {
  await updateTrackingRecords(
    state.payload,
    outgoingEmailId,
    report.action !== 'failed',
    `X-Postfix-Queue-ID: ${quotedQueueId}\nAction: ${report.action}`,
    RAW_REPORT,
    [{ email: to, ...report }],
  );
};

/** Sends a mail on a given day and reads one report about it right away. */
const mailOnDay = async (
  state: World,
  day: number,
  report: { action: string; status: string },
): Promise<string> => {
  const outgoingEmailId = await sendOnDay(state, day);
  await reportOn(state, outgoingEmailId, report);
  return outgoingEmailId;
};

/** What the resend endpoint does to a mail: one more send under the same id. */
const resendOnDay = async (
  state: World,
  mail: string,
  day: number,
  queueId = '',
): Promise<void> => {
  jest.setSystemTime(START + day * DAY_MS);
  const row = state.mails.find((candidate) => candidate.id === mail);
  const now = new Date().toISOString();
  await state.payload.update({
    collection: 'outgoing-emails',
    id: mail,
    data: {
      smtpReceivedAt: now,
      smtpResults: [
        ...(row?.['smtpResults'] as unknown[]),
        {
          success: true,
          retriggeredBy: 'admin',
          retriggeredAt: now,
          response: { response: `250 2.0.0 Ok: queued as ${queueId}` },
        },
      ],
    },
  });
};

// What Microsoft 365 answers for a recipient it does not know, and for a broken tenant.
const unreachable = { action: 'failed', status: '5.4.1' };
const relayed = { action: 'relayed', status: '2.0.0' };

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  mockRedisStore.clear();
  delete mockRedisFailure.error;
});
afterEach(() => {
  jest.useRealTimers();
});

describe('suppressing addresses that keep bouncing', () => {
  it('keeps writing to an address that could not be reached once', async () => {
    const state = world();
    await mailOnDay(state, 0, unreachable);

    expect(state.suppressions).toEqual([]);
  });

  it('suppresses an address that still cannot be reached two weeks later', async () => {
    const state = world();
    await mailOnDay(state, 0, unreachable);
    const second = await mailOnDay(state, 14, unreachable);

    expect(state.suppressions).toEqual([
      expect.objectContaining({ email: 'avp@example.com', status: '5.4.1', outgoingEmail: second }),
    ]);
  });

  it.each([
    ['a full mailbox', '5.2.2'],
    ['a domain that does not resolve', '5.4.4'],
    ['a mail given up on after days of retries', '4.4.1'],
  ])('counts %s the same way', async (_, status) => {
    const state = world();
    await mailOnDay(state, 0, { action: 'failed', status });
    await mailOnDay(state, 20, { action: 'failed', status });

    expect(state.suppressions).toHaveLength(1);
  });

  it('does not suppress on bounces that are only days apart', async () => {
    // A provider that is down for a week bounces everything sent to it in that week.
    const state = world();
    await mailOnDay(state, 0, unreachable);
    await mailOnDay(state, 3, unreachable);
    await mailOnDay(state, 7, unreachable);

    expect(state.suppressions).toEqual([]);
  });

  it('goes by when the mails were sent, not by when their reports are read', async () => {
    // Two mails a day apart, whose bounces are read weeks apart.
    const state = world();
    const first = await sendOnDay(state, 0);
    const second = await sendOnDay(state, 1);
    await reportOn(state, first, unreachable);
    jest.setSystemTime(START + 30 * DAY_MS);
    await reportOn(state, second, unreachable);

    expect(state.suppressions).toEqual([]);
  });

  it('starts over when a mail gets through in between', async () => {
    const state = world();
    await mailOnDay(state, 0, unreachable);
    await mailOnDay(state, 7, relayed);
    await mailOnDay(state, 14, unreachable);

    expect(state.suppressions).toEqual([]);
  });

  it('does not take the hand-off report of a bounced mail for a delivery', async () => {
    // The relay confirms it passed the mail on, and the next server bounces it afterwards.
    const state = world();
    const first = await mailOnDay(state, 0, unreachable);
    await reportOn(state, first, relayed);
    const second = await mailOnDay(state, 7, unreachable);
    await reportOn(state, first, relayed);
    await reportOn(state, second, relayed);
    await mailOnDay(state, 14, unreachable);

    expect(state.suppressions).toHaveLength(1);
  });

  it('does not take the hand-off report for a delivery when it is read before the bounce', async () => {
    const state = world();
    await mailOnDay(state, 0, unreachable);
    const second = await mailOnDay(state, 14, relayed);
    await reportOn(state, second, unreachable);

    expect(state.suppressions).toHaveLength(1);
  });

  it('does not let a mail from before the bounces count as getting through', async () => {
    const state = world();
    const earlier = await sendOnDay(state, 0);
    await mailOnDay(state, 1, unreachable);
    await reportOn(state, earlier, relayed);
    await mailOnDay(state, 15, unreachable);

    expect(state.suppressions).toHaveLength(1);
  });

  it('lifts the suppression when a delivery in between is only read afterwards', async () => {
    // The bounce job was down for a day and reads the newest notification first.
    const state = world();
    await mailOnDay(state, 0, unreachable);
    const delivered = await sendOnDay(state, 13);
    await mailOnDay(state, 14, unreachable);
    expect(state.suppressions).toHaveLength(1);

    await reportOn(state, delivered, relayed);

    expect(state.suppressions).toEqual([]);
  });

  it('keeps an address whose mailbox does not exist suppressed whatever is read later', async () => {
    const state = world();
    await mailOnDay(state, 0, unreachable);
    const delivered = await sendOnDay(state, 5);
    await mailOnDay(state, 6, { action: 'failed', status: '5.1.1' });

    await reportOn(state, delivered, relayed);

    expect(state.suppressions).toHaveLength(1);
  });

  it('keeps an address suppressed once its mailbox turns out not to exist', async () => {
    // Suppressed for repeated bounces first, then a late delivery from in between is read.
    const state = world();
    await mailOnDay(state, 0, unreachable);
    const delivered = await sendOnDay(state, 13);
    const second = await mailOnDay(state, 14, unreachable);
    await reportOn(state, second, { action: 'failed', status: '5.1.1' });

    await reportOn(state, delivered, relayed);

    expect(state.suppressions).toEqual([expect.objectContaining({ status: '5.1.1' })]);
  });

  it('counts a resend that bounces again as a second bounce', async () => {
    const state = world();
    const mail = await mailOnDay(state, 0, unreachable);
    await resendOnDay(state, mail, 14);
    await reportOn(state, mail, unreachable);

    expect(state.suppressions).toHaveLength(1);
  });

  it('counts a resend that gets through as a delivery', async () => {
    const state = world();
    const mail = await mailOnDay(state, 0, unreachable);
    await resendOnDay(state, mail, 7);
    await reportOn(state, mail, relayed);
    await mailOnDay(state, 14, unreachable);

    expect(state.suppressions).toEqual([]);
  });

  it('counts a delivery that is read before the bounces around it', async () => {
    const state = world();
    const first = await sendOnDay(state, 0);
    await mailOnDay(state, 7, relayed);
    const last = await sendOnDay(state, 14);

    await reportOn(state, first, unreachable);
    await reportOn(state, last, unreachable);

    expect(state.suppressions).toEqual([]);
  });

  it('counts a late bounce of the first send for that send, not for the resend', async () => {
    const state = world();
    await mailOnDay(state, 0, unreachable);
    state.sendEmail.mockResolvedValueOnce({
      response: '250 2.0.0 Ok: queued as FIRST01',
      messageId: MESSAGE_ID,
    });
    const mail = await sendOnDay(state, 1);
    await resendOnDay(state, mail, 7, 'SECOND1');
    await reportOn(state, mail, relayed, 'avp@example.com', 'SECOND1');

    // The first send bounced after all, and its report is only read now.
    await reportOn(state, mail, unreachable, 'avp@example.com', 'FIRST01');
    await mailOnDay(state, 15, unreachable);

    // The resend on day 7 got through, so the bounces do not span two weeks unbroken.
    expect(state.suppressions).toEqual([]);
  });

  it('ties a bounce from a later server to its send through the hand-off report', async () => {
    const state = world();
    await mailOnDay(state, 0, unreachable);
    state.sendEmail.mockResolvedValueOnce({
      response: '250 2.0.0 Ok: queued as FIRST01',
      messageId: MESSAGE_ID,
    });
    const mail = await sendOnDay(state, 1);
    // Our server hands the first send to the next one, which names its own id for it.
    await updateTrackingRecords(
      state.payload,
      mail,
      true,
      'X-Postfix-Queue-ID: FIRST01\nAction: relayed\n250 2.0.0 Ok: queued as NEXTHOP01',
      RAW_REPORT,
      [{ email: 'avp@example.com', ...relayed }],
    );
    await resendOnDay(state, mail, 2, 'SECOND1');
    await reportOn(state, mail, relayed, 'avp@example.com', 'SECOND1');

    // The next server gives up on the first send and quotes only its own id.
    await reportOn(state, mail, unreachable, 'avp@example.com', 'NEXTHOP01');
    await mailOnDay(state, 16, unreachable);

    // The resend on day 2 got through. Counted for the resend, the bounce would erase that.

    expect(state.suppressions).toEqual([]);
  });

  it('suppresses on the next reading when the list could not be written the first time', async () => {
    const state = world();
    await mailOnDay(state, 0, unreachable);
    const second = await sendOnDay(state, 14);
    const create = (state.payload as unknown as { create: unknown }).create;
    (state.payload as unknown as { create: unknown }).create = (): Promise<never> =>
      Promise.reject(new Error('connection timed out'));
    await expect(reportOn(state, second, unreachable)).rejects.toThrow('connection timed out');

    (state.payload as unknown as { create: unknown }).create = create;
    await reportOn(state, second, unreachable);

    expect(state.suppressions).toHaveLength(1);
  });

  it('never suppresses on rejections that are about the sender', async () => {
    const state = world();
    await mailOnDay(state, 0, { action: 'failed', status: '5.7.1' });
    await mailOnDay(state, 20, { action: 'failed', status: '5.7.1' });
    await mailOnDay(state, 40, { action: 'failed', status: '5.0.0' });

    expect(state.suppressions).toEqual([]);
  });

  it('still records the bounce on the mail when the count cannot be kept', async () => {
    const state = world();
    mockRedisFailure.error = new Error('connect ECONNREFUSED');

    await mailOnDay(state, 0, unreachable);

    expect(state.suppressions).toEqual([]);
    expect(state.mails[0]).toEqual(expect.objectContaining({ deliveryStatus: 'error' }));
  });
});

describe('suppressing addresses that bounced', () => {
  it('suppresses an address whose mailbox does not exist', async () => {
    const { suppressions, mails } = await bounceFrom('Gone@example.com', {
      email: 'gone@example.com',
      action: 'failed',
      status: '5.1.1',
    });

    expect(suppressions).toEqual([
      expect.objectContaining({
        email: 'gone@example.com',
        status: '5.1.1',
        outgoingEmail: mails[0]?.id,
      }),
    ]);
  });

  it.each([
    ['a full mailbox', 'failed', '5.2.2'],
    ['a policy rejection', 'failed', '5.7.1'],
    ['a failed SPF check', 'failed', '5.0.0'],
    ['a domain that does not resolve', 'failed', '5.4.4'],
    ['a delay', 'delayed', '4.4.1'],
  ])('keeps writing to an address after %s', async (_, action, status) => {
    const { suppressions } = await bounceFrom('full@example.com', {
      email: 'full@example.com',
      action,
      status,
    });

    expect(suppressions).toEqual([]);
  });

  it('does not suppress on a notification that does not quote the Message-ID of the mail', async () => {
    // Anybody can write to the address reports come back to and claim a mailbox is gone.
    const state = world();
    const { outgoingEmailId } = await sendTrackedEmail(state.payload, {
      to: 'avp@example.com',
      subject: 'Rechnung',
    });
    const forged = 'Message-ID: <avp@example.com>\nFinal-Recipient: rfc822; avp@example.com';

    await expect(
      updateTrackingRecords(state.payload, outgoingEmailId, false, 'Action: failed', forged, [
        { email: 'avp@example.com', action: 'failed', status: '5.1.1' },
      ]),
    ).resolves.toBe(false);

    expect(state.suppressions).toEqual([]);
    expect(state.mails[0]?.['deliveryStatus']).toBe('success');
    expect(state.mails[0]?.['smtpResults']).toHaveLength(1);
  });

  it('keeps a mailing list reachable when the mailbox of one member is gone', async () => {
    // What comes back from a Cevi.DB group or a forwarding address names the member.
    const { payload, suppressions, sendEmail } = await bounceFrom('hof-uster@lists.example.com', {
      email: 'member@example.org',
      action: 'failed',
      status: '5.1.1',
    });

    expect(suppressions).toEqual([]);

    sendEmail.mockClear();
    await sendTrackedEmail(payload, { to: 'hof-uster@lists.example.com', subject: 'Erinnerung' });
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('lists an address once however often it bounces', async () => {
    const state = await bounceFrom('gone@example.com', {
      email: 'gone@example.com',
      action: 'failed',
      status: '5.1.1',
    });
    const bounce = { email: 'gone@example.com', action: 'failed', status: '5.1.1' };
    await updateTrackingRecords(
      state.payload,
      String(state.mails[0]?.id),
      false,
      'Action: failed',
      RAW_REPORT,
      [bounce],
    );

    expect(state.suppressions).toHaveLength(1);
  });

  it('withholds a mail to a suppressed address and says why on its row', async () => {
    const { payload, mails, sendEmail } = world(['gone@example.com']);

    const result = await sendTrackedEmail(payload, { to: 'Gone@example.com', subject: 'Rechnung' });

    expect(sendEmail).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
    expect(result.error).toContain('gone@example.com bounced before');
    expect(mails[0]).toEqual(
      expect.objectContaining({
        deliveryStatus: 'error',
        smtpResults: [expect.objectContaining({ success: false, error: result.error })],
      }),
    );
  });

  it('still sends to the other recipients of a mail', async () => {
    const { payload, mails, sendEmail } = world(['gone@example.com']);

    const result = await sendTrackedEmail(payload, {
      to: 'gone@example.com, avp@example.com',
      subject: 'Erinnerung',
    });

    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: ['avp@example.com'] }));
    expect(result.success).toBe(true);
    expect(mails[0]?.['smtpResults']).toEqual([
      expect.objectContaining({ success: false, to: 'gone@example.com' }),
      expect.objectContaining({ success: true, to: 'avp@example.com' }),
    ]);
  });

  it('leaves a suppressed address out of the copies of a mail', async () => {
    const { payload, sendEmail } = world(['gone@example.com']);

    await sendTrackedEmail(payload, {
      to: 'avp@example.com',
      cc: ['gone@example.com', 'coach@example.com'],
      bcc: { name: 'Gone', address: 'gone@example.com' },
      subject: 'Freigabe',
    });

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: ['avp@example.com'], cc: ['coach@example.com'], bcc: [] }),
    );
  });

  it('does not write to an address that is only the display name of a copy', async () => {
    const { payload, sendEmail } = world(['gone@example.com']);

    await sendTrackedEmail(payload, {
      to: 'gone@example.com',
      cc: [
        '"observer@example.com" <coach@example.com>',
        String.raw`"Team \"other@example.com (copy)\" member" <avp@example.com>`,
      ],
      subject: 'Freigabe',
    });

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: [], cc: ['coach@example.com', 'avp@example.com'] }),
    );
  });

  it('still sends a mail whose only suppressed recipient was a copy', async () => {
    const { payload, mails, sendEmail } = world(['gone@example.com']);

    const result = await sendTrackedEmail(payload, {
      to: 'avp@example.com',
      cc: 'gone@example.com',
      subject: 'Freigabe',
    });

    expect(result.success).toBe(true);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(mails[0]?.['smtpResults']).toHaveLength(2);
  });

  it('suppresses an address with an apostrophe as it is written', async () => {
    const { suppressions } = await bounceFrom("o'neill@example.com", {
      email: "o'neill@example.com",
      action: 'failed',
      status: '5.1.1',
    });

    expect(suppressions).toEqual([expect.objectContaining({ email: "o'neill@example.com" })]);
  });

  it('leaves the notification to be read again when the list cannot be written', async () => {
    const state = world();
    const { outgoingEmailId } = await sendTrackedEmail(state.payload, {
      to: 'gone@example.com',
      subject: 'Rechnung',
    });
    (state.payload as unknown as { find: unknown }).find = (): Promise<never> =>
      Promise.reject(new Error('connection timed out'));
    const bounce = { email: 'gone@example.com', action: 'failed', status: '5.1.1' };

    await expect(
      updateTrackingRecords(state.payload, outgoingEmailId, false, 'Action: failed', RAW_REPORT, [
        bounce,
      ]),
    ).rejects.toThrow('connection timed out');
    // Nothing was recorded yet, so reading it again does not record the bounce twice.
    expect(state.mails[0]?.['smtpResults']).toHaveLength(1);
  });

  it('does not send a mail whose recipients could not be checked, and says so on its row', async () => {
    const { payload, mails, sendEmail } = world();
    (payload as unknown as { find: unknown }).find = (): Promise<never> =>
      Promise.reject(new Error('connection timed out'));

    const result = await sendTrackedEmail(payload, { to: 'avp@example.com', subject: 'Rechnung' });

    expect(sendEmail).not.toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({ success: false, error: 'connection timed out' }),
    );
    expect(mails[0]?.['deliveryStatus']).toBe('error');
  });

  it('sends a mail unchanged when no recipient is suppressed', async () => {
    const { payload, sendEmail } = world(['gone@example.com']);

    await sendTrackedEmail(payload, { to: 'avp@example.com', subject: 'Erinnerung' });

    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'avp@example.com' }));
  });
});

describe('refusals because the mail server limit is reached', () => {
  const LIMIT_REFUSAL =
    'Message failed: 554 5.7.0 Your message could not be sent. The limit on the number of allowed outgoing messages was exceeded. Try again later.';

  it('puts a queued mail back into the queue instead of failing it', async () => {
    const { payload, mails, sendEmail } = world();
    sendEmail.mockRejectedValueOnce(new Error(LIMIT_REFUSAL));
    mails.push({
      id: 'queued-1',
      to: 'eltern@example.com',
      subject: 'Rechnung',
      deliveryStatus: 'pending',
    });

    const result = await sendTrackedEmail(
      payload,
      { to: 'eltern@example.com', subject: 'Rechnung' },
      undefined,
      undefined,
      'queued-1',
      true,
    );

    expect(result).toMatchObject({ success: false, serverUnavailable: true, queued: true });
    expect(mails[0]?.['deliveryStatus']).toBe('queued');
    // the refusal stays visible on the mail
    expect(JSON.stringify(mails[0]?.['smtpResults'])).toContain('limit on the number');
    expect(JSON.stringify(mails[0]?.['smtpResults'])).not.toContain('temporary');
  });

  it('fails a mail whose sender did not ask for it to wait', async () => {
    const { payload, mails, sendEmail } = world();
    sendEmail.mockRejectedValueOnce(new Error(LIMIT_REFUSAL));

    const result = await sendTrackedEmail(payload, {
      to: 'eltern@example.com',
      subject: 'Bestätigung',
    });

    expect(result).toMatchObject({ success: false, serverUnavailable: true });
    expect(mails[0]?.['deliveryStatus']).toBe('error');
  });

  it('writes what the queue needs with the refusal', async () => {
    const { payload, mails, sendEmail } = world();
    sendEmail.mockRejectedValueOnce(new Error(LIMIT_REFUSAL));

    await sendTrackedEmail(
      payload,
      { to: 'eltern@example.com', subject: 'Bestätigung' },
      undefined,
      undefined,
      undefined,
      () => Promise.resolve({ queuedHeaders: { replyTo: 'kernteam@example.com' } }),
    );

    expect(mails[0]).toMatchObject({
      deliveryStatus: 'queued',
      queuedHeaders: { replyTo: 'kernteam@example.com' },
    });
  });

  it('fails the mail when what the queue needs cannot be kept', async () => {
    const { payload, mails, sendEmail } = world();
    sendEmail.mockRejectedValueOnce(new Error(LIMIT_REFUSAL));

    await sendTrackedEmail(
      payload,
      { to: 'eltern@example.com', subject: 'Bestätigung' },
      undefined,
      undefined,
      undefined,
      () => Promise.reject(new Error('bucket unreachable')),
    );

    expect(mails[0]?.['deliveryStatus']).toBe('error');
  });

  it('fails a queued mail the server refused for another reason', async () => {
    const { payload, mails, sendEmail } = world();
    sendEmail.mockRejectedValueOnce(new Error('550 5.1.1 Mailbox unavailable'));
    mails.push({
      id: 'queued-1',
      to: 'eltern@example.com',
      subject: 'Rechnung',
      deliveryStatus: 'pending',
    });

    const result = await sendTrackedEmail(
      payload,
      { to: 'eltern@example.com', subject: 'Rechnung' },
      undefined,
      undefined,
      'queued-1',
      true,
    );

    expect(result.serverUnavailable).toBeUndefined();
    expect(mails[0]?.['deliveryStatus']).toBe('error');
  });
});

const unreachableError = (): Error =>
  Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:587'), {
    code: 'ESOCKET',
    syscall: 'connect',
  });
const hoursAgo = (hours: number): string =>
  new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

const sendQueued = async (
  error: Error,
  smtpResults: unknown[] = [],
): Promise<{ result: unknown; mail: Record<string, unknown> | undefined }> => {
  const { payload, mails, sendEmail } = world();
  sendEmail.mockRejectedValueOnce(error);
  mails.push({
    id: 'queued-1',
    to: 'eltern@example.com',
    subject: 'Rechnung',
    deliveryStatus: 'pending',
    smtpResults,
  });
  const result = await sendTrackedEmail(
    payload,
    { to: 'eltern@example.com', subject: 'Rechnung' },
    undefined,
    undefined,
    'queued-1',
    true,
  );
  return { result, mail: mails[0] };
};

describe('a mail server that does not take the mail for now', () => {
  it('keeps the mail in the queue while the server cannot be reached', async () => {
    const { result, mail } = await sendQueued(unreachableError());

    expect(result).toMatchObject({ success: false, serverUnavailable: true, queued: true });
    expect(mail?.['deliveryStatus']).toBe('queued');
    // what the count of the day and the history of the mail go by
    expect(mail?.['smtpResults']).toEqual([expect.objectContaining({ temporary: true })]);
  });

  it('keeps a mail in the queue the server put off, without calling the server unavailable', async () => {
    const greylisted = Object.assign(new Error('450 4.2.0 Greylisted'), {
      code: 'EENVELOPE',
      command: 'RCPT TO',
      responseCode: 450,
    });

    const { result, mail } = await sendQueued(greylisted);

    expect(result).toMatchObject({ queued: true });
    expect(result).not.toHaveProperty('serverUnavailable');
    expect(mail?.['deliveryStatus']).toBe('queued');
  });

  it('fails a mail whose connection broke, as the server may have taken it', async () => {
    const dropped = Object.assign(new Error('Connection closed unexpectedly'), {
      code: 'ECONNECTION',
      command: 'CONN',
    });

    const { result, mail } = await sendQueued(dropped);

    expect(result).not.toHaveProperty('queued');
    expect(mail?.['deliveryStatus']).toBe('error');
  });

  it('fails a mail to a wrong address at once', async () => {
    const unknown = Object.assign(new Error('550 5.1.1 User unknown'), {
      code: 'EENVELOPE',
      command: 'RCPT TO',
      responseCode: 550,
    });

    const { mail } = await sendQueued(unknown);

    expect(mail?.['deliveryStatus']).toBe('error');
  });

  it('gives a mail up that could not be sent for a day', async () => {
    const attempts = [25, 12, 1].map((hours) => ({
      success: false,
      temporary: true,
      sentAt: hoursAgo(hours),
    }));

    const afterADay = await sendQueued(unreachableError(), attempts);
    const before = await sendQueued(unreachableError(), attempts.slice(1));

    expect(afterADay.mail?.['deliveryStatus']).toBe('error');
    expect(before.mail?.['deliveryStatus']).toBe('queued');
  });

  it('counts the day past the entries that are no attempt', async () => {
    const attempts = [25, 12, 1].flatMap((hours) => [
      { success: false, to: 'gone@example.com', error: 'Not sent' },
      { success: false, temporary: true, sentAt: hoursAgo(hours) },
      { success: false, bounceReport: true, receivedAt: hoursAgo(hours), error: 'delayed' },
    ]);

    const { mail } = await sendQueued(unreachableError(), attempts);

    expect(mail?.['deliveryStatus']).toBe('error');
  });

  it('starts the day again when a person resends the mail', async () => {
    const attempts = [
      { success: false, temporary: true, sentAt: hoursAgo(30) },
      { success: false, temporary: true, retriggeredAt: hoursAgo(2) },
    ];

    const { mail } = await sendQueued(unreachableError(), attempts);

    expect(mail?.['deliveryStatus']).toBe('queued');
  });
});
