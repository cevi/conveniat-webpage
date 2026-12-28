const OFFLINE_FILE_PARAMETER = 'offline-file';

/**
 * Marks the address of an uploaded file that has to open without a connection. The service worker
 * keeps a copy of what it loads from a marked address, and leaves every other file to the browser.
 *
 * @param url the file's address as stored by Payload
 */
export const asOfflineFile = (url: string): string =>
  `${url}${url.includes('?') ? '&' : '?'}${OFFLINE_FILE_PARAMETER}=1`;

/** Whether an address was marked with `asOfflineFile`. */
export const isOfflineFile = (url: URL): boolean => url.searchParams.has(OFFLINE_FILE_PARAMETER);
