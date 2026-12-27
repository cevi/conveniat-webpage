/**
 * How each browser words a request whose connection was lost, before or while the answer arrived.
 * Chrome and Safari may append the host in parentheses.
 */
const BROWSER_WORDINGS: readonly RegExp[] = [
  // Chrome
  /^Failed to fetch( \(.*\))?$/,
  /^network error$/,
  // Firefox
  /^NetworkError when attempting to fetch resource\.$/,
  /^Error in input stream$/,
  // Safari
  /^Load failed( \(.*\))?$/,
  /^The network connection was lost\.$/,
  /^The Internet connection appears to be offline\.$/,
];

/**
 * How React fails what it still waited for when the stream of a page ended early. This is what a
 * document cut off mid-way leads to, whatever the browser.
 */
const REACT_CONNECTION_CLOSED = /^Connection closed\.$|\bReact error #412\b/;

/**
 * Whether `error` means the page could not be loaded completely because the connection dropped,
 * rather than a fault in the page. Trying again is all it takes.
 *
 * The whole message is compared, because a missing chunk of an old build reads similarly
 * ("Failed to fetch dynamically imported module") and needs another recovery, see
 * `chunk-error-recovery`.
 *
 * @param error the thrown value
 */
export const isConnectionLostError = (error: unknown): boolean =>
  error instanceof Error &&
  (REACT_CONNECTION_CLOSED.test(error.message) ||
    BROWSER_WORDINGS.some((wording) => wording.test(error.message)));
