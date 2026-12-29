import type { StoredTopic } from '@/features/concepts/markdown/parse-page';
import { redis } from '@/lib/db/redis';
import { createHash, randomUUID } from 'node:crypto';

/**
 * Names the state of a page's text. It is made from the text itself, so publishing a draft does
 * not change it, and any edit does, wherever it was made.
 */
export const conceptVersion = (page: {
  title?: string | null;
  topics?: readonly StoredTopic[] | null;
}): string =>
  createHash('sha256')
    .update(
      JSON.stringify([
        page.title ?? '',
        (page.topics ?? []).map(({ key, markdown, archived }) => [
          key ?? '',
          markdown ?? '',
          archived === true,
        ]),
      ]),
    )
    .digest('hex')
    .slice(0, 12);

const LOCK_TTL_MS = 30_000;

const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end
return 0
`;

type ReleaseLock = () => Promise<void>;

/** Takes the lock of a page and answers with what releases it, or undefined when it is taken. */
export const takeConceptLock = async (slug: string): Promise<ReleaseLock | undefined> => {
  const key = `concept-page-lock:${slug}`;
  const holder = randomUUID();
  if ((await redis.set(key, holder, 'PX', LOCK_TTL_MS, 'NX')) !== 'OK') return undefined;
  return async () => {
    await redis.eval(RELEASE_SCRIPT, 1, key, holder);
  };
};

/**
 * Says in the context of a Payload operation that its caller has the lock already, so the hooks of
 * the collection do not wait for it.
 */
export const HOLDS_CONCEPT_LOCK = { holdsConceptLock: true } as const;

/**
 * Runs one change of a page's text at a time, so that of two changes based on the same version the
 * second sees the first. Answers undefined when another one is running.
 */
export const withConceptLock = async <T>(
  slug: string,
  change: () => Promise<T>,
): Promise<T | undefined> => {
  const release = await takeConceptLock(slug);
  if (release === undefined) return undefined;
  try {
    return await change();
  } finally {
    await release();
  }
};
