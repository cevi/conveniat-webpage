jest.mock('@/lib/hitobito', () => ({ HITOBITO_CONFIG: { baseUrl: 'https://db.cevi.test' } }));
jest.mock('@/lib/hitobito/client', () => ({ HitobitoClient: class {} }));

import {
  keepCeviDatabaseSessionAlive,
  wasCeviDatabaseSessionUsedRecently,
} from '@/features/payload-cms/payload-cms/utils/cevidb-session-keepalive';
import { SessionExpiredError } from '@/lib/hitobito/errors';
import type { Payload } from 'payload';

const OK_PAGE = { response: { ok: true, status: 200 } };

const setup = (
  browserCookie: string,
): {
  payload: Payload;
  warn: jest.Mock;
  info: jest.Mock;
  flags: {
    set: jest.Mock;
    setex: jest.Mock;
    del: jest.Mock;
    exists: jest.Mock;
    get: jest.Mock;
    incr: jest.Mock;
  };
} => {
  let failures = 0;
  const warn = jest.fn();
  const info = jest.fn();
  const payload = {
    findGlobal: jest.fn().mockResolvedValue({ browserCookie }),
    logger: { warn, info, debug: jest.fn() },
  } as unknown as Payload;
  return {
    payload,
    warn,
    info,
    flags: {
      set: jest.fn().mockResolvedValue('OK'),
      setex: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(0),
      exists: jest.fn().mockResolvedValue(0),
      get: jest.fn().mockResolvedValue(null),
      // Redis starts a counter it does not hold at 1
      incr: jest.fn().mockImplementation(() => Promise.resolve((failures += 1))),
    },
  };
};

describe('keepCeviDatabaseSessionAlive', () => {
  it('uses the stored session once', async () => {
    const { payload, flags } = setup('_session_id=abc');
    const ping = jest.fn().mockResolvedValue(OK_PAGE);

    expect(await keepCeviDatabaseSessionAlive(payload, flags, ping)).toBe('alive');
    expect(ping).toHaveBeenCalledWith('_session_id=abc');
  });

  it('asks Cevi.DB nothing on a deployment without a cookie', async () => {
    const { payload, flags } = setup('');
    const ping = jest.fn();

    expect(await keepCeviDatabaseSessionAlive(payload, flags, ping)).toBe('no-cookie');
    expect(ping).not.toHaveBeenCalled();
  });

  it('reports an expired session once, not on every run', async () => {
    const { payload, flags, warn } = setup('_session_id=abc');
    const ping = jest.fn().mockRejectedValue(new SessionExpiredError('https://db.cevi.test/'));
    // The second run finds the report already made.
    flags.set.mockResolvedValueOnce('OK').mockResolvedValueOnce('');

    expect(await keepCeviDatabaseSessionAlive(payload, flags, ping)).toBe('expired');
    expect(await keepCeviDatabaseSessionAlive(payload, flags, ping)).toBe('expired');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('says so when a new cookie made the session work again', async () => {
    const { payload, flags, info } = setup('_session_id=new');
    flags.del.mockResolvedValue(1);

    await keepCeviDatabaseSessionAlive(payload, flags, jest.fn().mockResolvedValue(OK_PAGE));

    expect(info).toHaveBeenCalledTimes(1);
  });

  it('does not take an error page for a working session', async () => {
    const { payload, flags, info } = setup('_session_id=abc');
    // The session was reported expired earlier; a 503 must not announce that it is back.
    flags.del.mockResolvedValue(1);
    const ping = jest.fn().mockResolvedValue({ response: { ok: false, status: 503 } });

    expect(await keepCeviDatabaseSessionAlive(payload, flags, ping)).toBe('unreachable');
    expect(flags.del).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalledWith('The Cevi.DB session works again.');
  });

  it('still reports an expired session when Redis is down', async () => {
    const { payload, flags, warn } = setup('_session_id=abc');
    flags.set.mockRejectedValue(new Error('redis down'));
    const ping = jest.fn().mockRejectedValue(new SessionExpiredError('https://db.cevi.test/'));

    expect(await keepCeviDatabaseSessionAlive(payload, flags, ping)).toBe('expired');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('still counts the session as alive when Redis is down', async () => {
    const { payload, flags } = setup('_session_id=abc');
    flags.del.mockRejectedValue(new Error('redis down'));

    expect(
      await keepCeviDatabaseSessionAlive(payload, flags, jest.fn().mockResolvedValue(OK_PAGE)),
    ).toBe('alive');
  });

  it('does not call the session expired when Cevi.DB cannot be reached', async () => {
    const { payload, flags, warn } = setup('_session_id=abc');
    const ping = jest.fn().mockRejectedValue(new Error('fetch failed'));

    expect(await keepCeviDatabaseSessionAlive(payload, flags, ping)).toBe('unreachable');
    expect(flags.set).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs why Cevi.DB could not be reached', async () => {
    const { payload, flags, info } = setup('_session_id=abc');
    const cause = Object.assign(new Error('Headers Timeout Error'), {
      code: 'UND_ERR_HEADERS_TIMEOUT',
    });
    const ping = jest.fn().mockRejectedValue(new TypeError('fetch failed', { cause }));

    await keepCeviDatabaseSessionAlive(payload, flags, ping);

    expect(info).toHaveBeenCalledWith(
      expect.objectContaining({ 'error.code': 'UND_ERR_HEADERS_TIMEOUT' }),
      expect.any(String),
    );
  });

  it('warns once in an outage, and says nothing else above debug after the first failure', async () => {
    const { payload, flags, warn, info } = setup('_session_id=abc');
    const ping = jest.fn().mockResolvedValue({ response: { ok: false, status: 503 } });

    for (let attempt = 0; attempt < 30; attempt += 1) {
      await keepCeviDatabaseSessionAlive(payload, flags, ping);
    }

    expect(warn).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('asks again when Redis cannot say whether Cevi.DB answered', async () => {
    const { flags } = setup('_session_id=abc');
    flags.exists.mockRejectedValue(new Error('redis down'));

    expect(await wasCeviDatabaseSessionUsedRecently(flags)).toBe(false);
  });
});
