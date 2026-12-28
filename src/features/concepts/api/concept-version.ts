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

/**
 * Runs one change of a page's text at a time, so that of two changes based on the same version the
 * second sees the first. Answers undefined when another one is running.
 */
export const withConceptLock = async <T>(
  slug: string,
  change: () => Promise<T>,
): Promise<T | undefined> => {
  const key = `concept-page-lock:${slug}`;
  const holder = randomUUID();
  if ((await redis.set(key, holder, 'PX', LOCK_TTL_MS, 'NX')) !== 'OK') return undefined;
  try {
    return await change();
  } finally {
    await redis.eval(RELEASE_SCRIPT, 1, key, holder);
  }
};
