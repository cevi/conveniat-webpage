import { z } from 'zod';

const STATUS_KEY = 'hitobito:session-status';

/** Longer than any outage of the jobs: an old answer with its date says more than none. */
const STATUS_TTL_SECONDS = 30 * 24 * 60 * 60;

const statusSchema = z.object({
  state: z.enum(['alive', 'expired', 'unreachable']),
  /** when this state was first found */
  since: z.iso.datetime(),
  checkedAt: z.iso.datetime(),
  /** `updatedAt` of the settings the checked cookie came from */
  cookieSavedAt: z.string(),
});

/** What the last request with the stored Cevi.DB session found. */
export type CeviDatabaseSessionStatus = z.infer<typeof statusSchema>;

interface StatusStore {
  get: (key: string) => Promise<string | null>;
  setex: (key: string, seconds: number, value: string) => Promise<unknown>;
}

/**
 * What the last request with the stored session found, or `undefined` when nothing is known of
 * the cookie saved at `cookieSavedAt`: an answer about the one before it says nothing about it.
 */
export const readCeviDatabaseSessionStatus = async (
  store: Pick<StatusStore, 'get'>,
  cookieSavedAt: string,
): Promise<CeviDatabaseSessionStatus | undefined> => {
  try {
    const status = statusSchema.parse(JSON.parse((await store.get(STATUS_KEY)) ?? 'null'));
    return status.cookieSavedAt === cookieSavedAt ? status : undefined;
  } catch {
    return undefined;
  }
};

/** Keeps what a request with the session found. Without Redis the page knows less, no more. */
export const rememberCeviDatabaseSessionStatus = async (
  store: StatusStore,
  state: CeviDatabaseSessionStatus['state'],
  cookieSavedAt: string,
): Promise<void> => {
  const checkedAt = new Date().toISOString();
  const last = await readCeviDatabaseSessionStatus(store, cookieSavedAt);
  const status: CeviDatabaseSessionStatus = {
    state,
    since: last?.state === state ? last.since : checkedAt,
    checkedAt,
    cookieSavedAt,
  };
  await store.setex(STATUS_KEY, STATUS_TTL_SECONDS, JSON.stringify(status)).catch(() => {});
};
