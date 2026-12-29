import { CONCEPT_PATH, GUEST_TOKEN_PREFIX } from '@/features/concepts/constants';

/** The secret of the guest link this page was opened with. It is in memory only, never stored. */
let secret: string | undefined;

/**
 * Takes the secret of a guest link out of the address, before analytics or anything else reads
 * it. Runs once at the start of every page, from `instrumentation-client.ts`.
 */
export const hideGuestLinkSecret = (target: Window): void => {
  const { pathname, search, hash } = target.location;
  if (!pathname.startsWith(`${CONCEPT_PATH}/`)) return;
  // a link pasted into a tab that shows the page already changes the part behind `#` alone
  target.addEventListener('hashchange', () => {
    if (target.location.hash.startsWith(GUEST_TOKEN_PREFIX)) target.location.reload();
  });
  if (!hash.startsWith(GUEST_TOKEN_PREFIX)) return;
  secret = hash.slice(GUEST_TOKEN_PREFIX.length);
  target.history.replaceState(target.history.state, '', `${pathname}${search}`);
};

/** Hands the secret over once, so that it is not sent a second time. */
export const takeGuestLinkSecret = (): string | undefined => {
  const taken = secret;
  secret = undefined;
  return taken;
};
