import {
  readCeviDatabaseSessionStatus,
  rememberCeviDatabaseSessionStatus,
} from '@/features/payload-cms/payload-cms/utils/cevidb-session-status';

const COOKIE = '2027-01-01T08:00:00.000Z';
const NEXT_COOKIE = '2027-01-01T11:00:00.000Z';

const createStore = (): {
  get: (key: string) => Promise<string | null>;
  setex: (key: string, seconds: number, value: string) => Promise<void>;
} => {
  const values = new Map<string, string>();
  return {
    get: (key) => Promise.resolve(values.get(key) ?? null),
    setex: (key, _seconds, value): Promise<void> => {
      values.set(key, value);
      return Promise.resolve();
    },
  };
};

describe('the kept state of the Cevi.DB session', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date('2027-01-01T10:00:00.000Z') }));
  afterEach(() => jest.useRealTimers());

  it('says since when a state lasts and when it was last seen', async () => {
    const store = createStore();
    await rememberCeviDatabaseSessionStatus(store, 'expired', COOKIE);
    jest.setSystemTime(new Date('2027-01-01T10:10:00.000Z'));
    await rememberCeviDatabaseSessionStatus(store, 'expired', COOKIE);

    expect(await readCeviDatabaseSessionStatus(store, COOKIE)).toMatchObject({
      state: 'expired',
      since: '2027-01-01T10:00:00.000Z',
      checkedAt: '2027-01-01T10:10:00.000Z',
    });
  });

  it('starts over with another state', async () => {
    const store = createStore();
    await rememberCeviDatabaseSessionStatus(store, 'unreachable', COOKIE);
    jest.setSystemTime(new Date('2027-01-01T10:10:00.000Z'));
    await rememberCeviDatabaseSessionStatus(store, 'alive', COOKIE);

    expect(await readCeviDatabaseSessionStatus(store, COOKIE)).toMatchObject({
      state: 'alive',
      since: '2027-01-01T10:10:00.000Z',
    });
  });

  it('does not pass an answer about the old cookie off as one about the new', async () => {
    const store = createStore();
    await rememberCeviDatabaseSessionStatus(store, 'expired', COOKIE);

    expect(await readCeviDatabaseSessionStatus(store, NEXT_COOKIE)).toBeUndefined();
  });

  it('knows nothing when Redis is down or holds something else', async () => {
    const down = { get: (): Promise<null> => Promise.reject(new Error('down')) };
    const other = { get: (): Promise<string> => Promise.resolve('{"state":"alive"}') };

    expect(await readCeviDatabaseSessionStatus(down, COOKIE)).toBeUndefined();
    expect(await readCeviDatabaseSessionStatus(other, COOKIE)).toBeUndefined();
  });
});
