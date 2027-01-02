/**
 * Where the app sends a user whose session has expired. `session=expired` keeps the onboarding on
 * the login even when the network does not answer: otherwise it lets the user into the cached
 * app, the app sends them back here once the network answers, and on flaky wifi that repeats.
 *
 * `redirectTo` is the page that is open, where the login leads back to.
 */
export const expiredSessionEntrypoint = (): string => {
  const { pathname, search } = globalThis.location;
  return `/entrypoint?${new URLSearchParams({ session: 'expired', redirectTo: pathname + search }).toString()}`;
};
