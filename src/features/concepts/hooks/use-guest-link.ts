'use client';

import { takeGuestLinkSecret } from '@/features/concepts/utils/guest-link-secret';
import { useCallback, useEffect, useRef, useState } from 'react';

/** `checking` until the page knows whether it was opened with a guest link. */
export type GuestLinkState = 'checking' | 'none' | 'opening' | 'invalid' | 'failed';

/** What the route answers when it set a new cookie, so the page looks different from now on. */
const NEW_COOKIE_STATUS = 201;

/**
 * Swaps the secret of a guest link for the guest's cookie and loads the page again with it.
 *
 * @param hasAccess whether the visitor sees the page already, as a guest who opens the link again
 */
export const useGuestLink = (
  slug: string,
  hasAccess: boolean,
): { state: GuestLinkState; retry: () => void } => {
  const [state, setState] = useState<GuestLinkState>('checking');
  const secret = useRef<string>(undefined);

  const open = useCallback(async (): Promise<void> => {
    setState('opening');
    try {
      const response = await fetch(`/api/concepts/${slug}/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: secret.current }),
      });
      if (response.status === NEW_COOKIE_STATUS || (response.ok && !hasAccess)) {
        globalThis.location.reload();
      } else if (response.ok) setState('none');
      else setState(response.status === 404 ? 'invalid' : 'failed');
    } catch {
      setState('failed');
    }
  }, [slug, hasAccess]);

  useEffect(() => {
    secret.current ??= takeGuestLinkSecret();
    // the secret is known in the browser only, so the server cannot render this state
    if (secret.current === undefined) setState('none');
    else void open();
  }, [open]);

  return { state, retry: () => void open() };
};
