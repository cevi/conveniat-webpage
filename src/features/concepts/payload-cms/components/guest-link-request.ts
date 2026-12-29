import { guestLinkRefusalTexts } from '@/features/concepts/payload-cms/concept-admin-texts';
import type { Locale } from '@/types/types';

/** Calls an endpoint of the guest links; answers with its data, or with why it refused in words. */
export const requestGuestLinks = async <T>(
  path: string,
  locale: Locale,
  body?: Record<string, unknown>,
): Promise<{ data: T } | { error: string }> => {
  try {
    const response = await fetch(`/api/concept-guest-links/${path}`, {
      credentials: 'include',
      ...(body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }),
    });
    const answer = (await response.json()) as unknown;
    if (response.ok) return { data: answer as T };
    const reason = (answer as { reason?: unknown } | null)?.reason;
    const known = typeof reason === 'string' && reason in guestLinkRefusalTexts;
    return {
      error:
        guestLinkRefusalTexts[known ? (reason as keyof typeof guestLinkRefusalTexts) : 'failed'][
          locale
        ],
    };
  } catch {
    return { error: guestLinkRefusalTexts.failed[locale] };
  }
};
