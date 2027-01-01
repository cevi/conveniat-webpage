import type * as NewestBuild from '@/lib/newest-build';

const BUILT_AT = 2000;
jest.mock('@/config/deployment-id', () => ({ builtAt: 2000 }));

const get = jest.fn();
const evaluate = jest.fn();
jest.mock('@/lib/db/redis', () => ({
  redis: {
    get: (...arguments_: unknown[]): unknown => get(...arguments_),
    eval: (...arguments_: unknown[]): unknown => evaluate(...arguments_),
  },
}));

// a fresh module per test, because it announces its build only once
const load = async (): Promise<typeof NewestBuild> => import('@/lib/newest-build');

beforeEach(() => {
  jest.resetModules();
  get.mockReset();
  evaluate.mockReset().mockResolvedValue(null);
});

describe('isNewerBuildServing', () => {
  it.each([
    ['a newer build is announced', '2001', true],
    ['this build is the newest', String(BUILT_AT), false],
    ['only an older build is announced', '1999', false],
    ['no build is announced', null, false],
  ])('when %s', async (_case, announced, expected) => {
    get.mockResolvedValue(announced);
    const { isNewerBuildServing } = await load();
    await expect(isNewerBuildServing()).resolves.toBe(expected);
  });

  it('announces this build before it takes its first write, and only then', async () => {
    const order: string[] = [];
    evaluate.mockImplementation(() => Promise.resolve(order.push('announce')));
    get.mockImplementation(() => Promise.resolve(void order.push('read')));
    const { isNewerBuildServing } = await load();

    await isNewerBuildServing();
    await isNewerBuildServing();

    expect(order).toEqual(['announce', 'read', 'read']);
  });

  it('announces with the next write when the first announcement failed', async () => {
    evaluate.mockRejectedValueOnce(new Error('Command timed out'));
    const { isNewerBuildServing } = await load();

    await expect(isNewerBuildServing()).resolves.toBe(false);
    await isNewerBuildServing();

    expect(evaluate).toHaveBeenCalledTimes(2);
  });

  it('lets editors save while Redis is down', async () => {
    get.mockRejectedValue(new Error('Command timed out'));
    const { isNewerBuildServing } = await load();
    await expect(isNewerBuildServing()).resolves.toBe(false);
  });
});

describe('announceBuild', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('announces once requests can reach this replica, and keeps doing so', async () => {
    const { announceBuild } = await load();
    announceBuild();
    announceBuild();
    expect(evaluate).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(15_000);
    expect(evaluate).toHaveBeenCalledTimes(3);
  });
});

const textFor = async (values: Record<string, string>): Promise<string> => {
  const { rolloutRefusalText } = await load();
  return rolloutRefusalText({
    get: (name) => (values[name] === undefined ? undefined : { value: values[name] }),
  });
};

describe('rolloutRefusalText', () => {
  it('speaks the language of the admin panel, then of the website, then German', async () => {
    await expect(textFor({ 'payload-lng': 'fr', 'next-locale': 'en' })).resolves.toMatch(/^Une/);
    await expect(textFor({ 'next-locale': 'en' })).resolves.toMatch(/^A new version/);
    await expect(textFor({ 'next-locale': 'xx' })).resolves.toMatch(/^Gerade/);
  });
});
