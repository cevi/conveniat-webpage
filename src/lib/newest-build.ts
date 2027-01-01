import { builtAt } from '@/config/deployment-id';
import { redis } from '@/lib/db/redis';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Cookie, i18nConfig } from '@/types/types';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('newest-build');

const KEY = 'cms:newest-build';
const TTL_MS = 15_000;
const RENEW_EVERY_MS = 5000;

/** Keeps the newest build time in the key; the replicas of an older build do not renew it. */
const ANNOUNCE_SCRIPT = `
local newest = tonumber(redis.call("get", KEYS[1]) or "0")
if newest <= tonumber(ARGV[1]) then
  redis.call("set", KEYS[1], ARGV[1], "PX", ARGV[2])
end
`;

/** Payload's cookie for the language of the admin panel. */
const ADMIN_LANGUAGE_COOKIE = 'payload-lng';

const refusalText: StaticTranslationString = {
  de: 'Gerade wird eine neue Version eingespielt. Es wurde nichts gespeichert, bitte in einer Minute nochmals versuchen.',
  fr: 'Une nouvelle version est en cours d’installation. Rien n’a été enregistré, veuillez réessayer dans une minute.',
  en: 'A new version is being installed. Nothing was saved, please try again in a minute.',
};

let isRenewing = false;
let hasAnnounced = false;

const announce = async (): Promise<void> => {
  await redis.eval(ANNOUNCE_SCRIPT, 1, KEY, builtAt, TTL_MS);
  hasAnnounced = true;
};

/**
 * Tells the other replicas that this build serves requests, for as long as this process lives.
 *
 * Called by the healthcheck once it answers ok: a release that never gets healthy must not take
 * the writes of the one still running. The first announcement waits for one interval, because
 * Swarm sends requests to a replica only a moment after it got healthy, and until then nobody
 * could take the writes the previous build refuses. A write that arrives earlier announces the
 * build itself, see {@link isNewerBuildServing}.
 */
export const announceBuild = (): void => {
  if (isRenewing) return;
  isRenewing = true;
  setInterval(() => {
    announce().catch((error: unknown) => {
      logger.warn('Could not announce the build', { error });
    });
  }, RENEW_EVERY_MS).unref();
};

/**
 * Whether a newer build than this one serves requests, as during a rollout. Without an answer
 * from Redis it is `false`: an editor who cannot save is worse than the short overlap.
 *
 * Payload drops every field it does not know when it reads a document, and then stores the whole
 * document again. A replica of the previous build that changes a document would so delete what
 * somebody entered in a field that only the newer build has.
 *
 * Asked before every write. The first one shows that requests reach this replica, so it announces
 * the build before it stores anything the previous build could delete again.
 */
export const isNewerBuildServing = async (): Promise<boolean> => {
  try {
    if (!hasAnnounced) await announce();
    return Number((await redis.get(KEY)) ?? 0) > builtAt;
  } catch (error: unknown) {
    logger.warn('Could not announce the build or read the newest one', { error });
    return false;
  }
};

/**
 * What somebody reads whose write this build refused and no newer one took.
 *
 * @param cookies - of the request; the language of the admin panel wins over the website's
 */
export const rolloutRefusalText = (cookies: {
  get: (name: string) => { value: string } | undefined;
}): string => {
  const locale = [ADMIN_LANGUAGE_COOKIE, Cookie.LOCALE_COOKIE]
    .map((name) => cookies.get(name)?.value)
    .find((value) => value !== undefined && i18nConfig.locales.includes(value));
  return refusalText[(locale ?? i18nConfig.defaultLocale) as Locale];
};
