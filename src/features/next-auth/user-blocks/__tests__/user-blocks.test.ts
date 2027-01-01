type UserBlocks = typeof import('@/features/next-auth/user-blocks/user-blocks');

const mockFindMany = jest.fn<Promise<{ ceviDbUuid: number }[]>, []>();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    userBlock: {
      findMany: (): unknown => mockFindMany(),
      deleteMany: (): unknown => Promise.resolve({ count: 1 }),
    },
  },
}));

/** A replica that has just started, without a list. */
const startReplica = (): UserBlocks => {
  delete (globalThis as unknown as Record<symbol, unknown>)[Symbol.for('conveniat.user-blocks')];
  jest.resetModules();
  return jest.requireActual<UserBlocks>('@/features/next-auth/user-blocks/user-blocks');
};

const LEA = 4711;
const down = (): Promise<never> => Promise.reject(new Error('Postgres is down'));

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  mockFindMany.mockResolvedValue([{ ceviDbUuid: LEA }]);
});
afterEach(() => jest.useRealTimers());

it('knows who is blocked, and reads the list once for many requests', async () => {
  const { isUserBlocked } = startReplica();

  await expect(
    Promise.all([isUserBlocked(LEA), isUserBlocked(42), isUserBlocked(null)]),
  ).resolves.toEqual([true, false, false]);
  expect(mockFindMany).toHaveBeenCalledTimes(1);
});

it('learns of a block made on another replica within ten seconds', async () => {
  mockFindMany.mockResolvedValueOnce([]);
  const { isUserBlocked } = startReplica();
  await expect(isUserBlocked(LEA)).resolves.toBe(false);

  jest.advanceTimersByTime(10_000);

  await expect(isUserBlocked(LEA)).resolves.toBe(true);
});

it('lets somebody in again right after they were unblocked', async () => {
  const { deleteUserBlock, isUserBlocked } = startReplica();
  await expect(isUserBlocked(LEA)).resolves.toBe(true);

  mockFindMany.mockResolvedValue([]);
  await deleteUserBlock(LEA);

  await expect(isUserBlocked(LEA)).resolves.toBe(false);
});

it('keeps the last list while Postgres is down, and blocks nobody else', async () => {
  const { isUserBlocked } = startReplica();
  await isUserBlocked(LEA);
  mockFindMany.mockImplementation(down);

  jest.advanceTimersByTime(10_000);

  await expect(isUserBlocked(LEA)).resolves.toBe(true);
  await expect(isUserBlocked(42)).resolves.toBe(false);
});

it('does not hold a request up for longer than a second', async () => {
  mockFindMany.mockReturnValue(new Promise(() => {}));
  const { isUserBlocked } = startReplica();

  const answer = isUserBlocked(42);
  await jest.advanceTimersByTimeAsync(1000);

  await expect(answer).resolves.toBe(false);
});

it('reads the list again at a login, and goes by the last one while Postgres is down', async () => {
  mockFindMany.mockResolvedValueOnce([]);
  const { isLoginBlocked, isUserBlocked } = startReplica();
  await isUserBlocked(LEA);

  await expect(isLoginBlocked(LEA)).resolves.toBe(true);

  mockFindMany.mockResolvedValue([]);
  await expect(isLoginBlocked(LEA)).resolves.toBe(false);
  await expect(isUserBlocked(LEA)).resolves.toBe(false);

  mockFindMany.mockResolvedValue([{ ceviDbUuid: LEA }]);
  await isLoginBlocked(LEA);
  mockFindMany.mockImplementation(down);
  await expect(isLoginBlocked(LEA)).resolves.toBe(true);
});

it('shares the list between the copies of the module in one process', async () => {
  const serverAction = startReplica();
  await serverAction.isUserBlocked(LEA);
  jest.resetModules();
  const routeHandler = jest.requireActual<UserBlocks>(
    '@/features/next-auth/user-blocks/user-blocks',
  );

  mockFindMany.mockResolvedValue([]);
  await serverAction.deleteUserBlock(LEA);

  await expect(routeHandler.isUserBlocked(LEA)).resolves.toBe(false);
});

it('refuses to answer a login before the list was ever read, and ends no session', async () => {
  mockFindMany.mockImplementation(down);
  const { isLoginBlocked, isUserBlocked } = startReplica();

  await expect(isLoginBlocked(LEA)).rejects.toThrow();
  await expect(isUserBlocked(LEA)).resolves.toBe(false);
});

it('does not let a slow read bring back a block that was lifted since', async () => {
  const slowRead = Promise.withResolvers<{ ceviDbUuid: number }[]>();
  mockFindMany.mockReturnValueOnce(slowRead.promise);
  const { deleteUserBlock, isUserBlocked } = startReplica();
  const whileReading = isUserBlocked(LEA);

  mockFindMany.mockResolvedValue([]);
  await deleteUserBlock(LEA);
  slowRead.resolve([{ ceviDbUuid: LEA }]);
  await whileReading;

  await expect(isUserBlocked(LEA)).resolves.toBe(false);
});
