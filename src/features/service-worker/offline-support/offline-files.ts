import { CACHE_NAMES } from '@/features/service-worker/constants';
import { ExpirationPlugin, NetworkFirst, type SerwistPlugin } from 'serwist';

/** A file has one copy, whatever the query says: the locale in it only names the download. */
const oneCopyPerFilePlugin: SerwistPlugin = {
  cacheKeyWillBeUsed: ({ request }) => {
    const { origin, pathname } = new URL(request.url);
    return Promise.resolve(`${origin}${pathname}`);
  },
};

/** An HTML answer is a login page or a captive portal (camp wifi), never the file. */
const onlyWholeFilesPlugin: SerwistPlugin = {
  cacheWillUpdate: ({ response }) => {
    const isPage = response.headers.get('content-type')?.includes('text/html') === true;
    return Promise.resolve(response.status === 200 && !isPage ? response : undefined);
  },
};

/**
 * Answers for the files marked with `asOfflineFile`: from the network, so that a replaced file
 * shows, and from the kept copy when the network does not answer in time.
 */
export const offlineFiles = new NetworkFirst({
  cacheName: CACHE_NAMES.OFFLINE_FILES,
  networkTimeoutSeconds: 3,
  plugins: [
    oneCopyPerFilePlugin,
    onlyWholeFilesPlugin,
    // files of cards that are gone make room for new ones
    new ExpirationPlugin({ maxEntries: 50 }),
  ],
});
