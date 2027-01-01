import prisma from '@/lib/db/prisma';
import { createLogger } from '@/utils/server-logger';

/*
A full admin can block a person from everything that needs a login. The block is a row of
`UserBlock` and holds until a full admin removes it.

Blocks are rare, so each replica keeps the whole list in memory and reads it again every few
seconds, whatever asks: the `jwt` callback for every request, an open chat stream, the push queue
and an MCP key. A replica learns of a new block at most `READ_INTERVAL_MS` late.

A Postgres that cannot answer keeps the list as it was last read: a block is rare, and an outage must
not sign everybody out.
*/

const logger = createLogger('user-blocks');

/** How long a replica uses the list before it reads it again. */
const READ_INTERVAL_MS = 10 * 1000;

/** How long a request waits for the list. A slow Postgres must not hold up every page. */
const READ_WAIT_MS = 1000;

/** What the query parameter `error` of the login page says after a blocked login. */
export const USER_BLOCKED_ERROR = 'blocked';

interface BlockList {
  /** Nothing until the first read succeeds. */
  blocked: ReadonlySet<number> | undefined;
  readAt: number;
  reading: Promise<void> | undefined;
  /** How many reads started, and the latest of them whose answer is in `blocked`. */
  startedReads: number;
  appliedRead: number;
}

// On `globalThis`, because the server actions and the route handlers each load their own copy of
// this module, and a block made in the one has to count in the other at once.
const holder = globalThis as unknown as Record<symbol, BlockList | undefined>;
const list = (holder[Symbol.for('conveniat.user-blocks')] ??= {
  blocked: undefined,
  readAt: 0,
  reading: undefined,
  startedReads: 0,
  appliedRead: 0,
});

const readBlocks = async (): Promise<void> => {
  const read = ++list.startedReads;
  try {
    const rows = await prisma.userBlock.findMany({ select: { ceviDbUuid: true } });
    // reads overlap, and a slow one must not put an older list in place of a newer one
    if (read < list.appliedRead) return;
    list.appliedRead = read;
    list.blocked = new Set(rows.map(({ ceviDbUuid }) => ceviDbUuid));
  } catch (error: unknown) {
    logger.warn('Could not read who is blocked, the list stays as it was', { error });
  }
};

/** Reads the list again, and lets every request that asks meanwhile wait for the same read. */
const refreshBlocks = (): Promise<void> => {
  list.readAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, READ_WAIT_MS);
  });
  const reading = Promise.race([readBlocks(), timeout]).finally(() => {
    clearTimeout(timer);
    if (list.reading === reading) list.reading = undefined;
  });
  list.reading = reading;
  return reading;
};

/** The Cevi.DB ids of everybody who is blocked. */
export const getBlockedCeviDatabaseIds = async (): Promise<ReadonlySet<number>> => {
  if (list.reading !== undefined) await list.reading;
  else if (Date.now() - list.readAt >= READ_INTERVAL_MS) await refreshBlocks();
  return list.blocked ?? new Set();
};

/** Whether a person is blocked, by their Cevi.DB id. */
export const isUserBlocked = async (
  ceviDatabaseId: number | null | undefined,
): Promise<boolean> => {
  if (typeof ceviDatabaseId !== 'number') return false;
  const blockedIds = await getBlockedCeviDatabaseIds();
  return blockedIds.has(ceviDatabaseId);
};

/**
 * Whether a person may not log in. Reads the list again first: nobody gets in on a list that is
 * seconds old, and the session of somebody just unblocked does not end as soon as it begins.
 *
 * @throws when this replica never read the list, so a login is refused while nobody can say who is
 *   blocked; running sessions go on
 */
export const isLoginBlocked = async (ceviDatabaseId: number): Promise<boolean> => {
  await refreshBlocks();
  if (list.blocked === undefined) throw new Error('Nobody knows yet who is blocked');
  return list.blocked.has(ceviDatabaseId);
};

/** A block as the admin panel shows it. */
export interface UserBlock {
  ceviDbUuid: number;
  userName: string;
  reason: string;
  createdAt: Date;
  blockedByName: string;
}

/** Everybody who is blocked, the latest block first. */
export const listUserBlocks = (): Promise<UserBlock[]> =>
  prisma.userBlock.findMany({ orderBy: { createdAt: 'desc' } });

/** The block of a person, if they have one. */
export const findUserBlock = (ceviDatabaseId: number): Promise<UserBlock | null> =>
  prisma.userBlock.findUnique({ where: { ceviDbUuid: ceviDatabaseId } });

/** Blocks a person. Somebody who is blocked already keeps their block as it is. */
export const createUserBlock = async (block: Omit<UserBlock, 'createdAt'>): Promise<UserBlock> => {
  const stored = await prisma.userBlock.upsert({
    where: { ceviDbUuid: block.ceviDbUuid },
    create: block,
    update: {},
  });
  await refreshBlocks();
  return stored;
};

/** Takes the block of a person away. */
export const deleteUserBlock = async (ceviDatabaseId: number): Promise<void> => {
  await prisma.userBlock.deleteMany({ where: { ceviDbUuid: ceviDatabaseId } });
  await refreshBlocks();
};
