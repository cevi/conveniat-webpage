import type { AccessGrantRefusal } from '@/features/payload-cms/payload-cms/endpoints/access-grant-endpoints';
import type { Locale, StaticTranslationString } from '@/types/types';

const refusalTexts: Record<AccessGrantRefusal | 'failed', StaticTranslationString> = {
  forbidden: {
    de: 'Nur Full Admins können Rechte ändern.',
    en: 'Only full admins may change rights.',
    fr: 'Seuls les full admins peuvent modifier les droits.',
  },
  invalid: {
    de: 'Dieses Recht gibt es nicht mehr. Lade die Seite neu.',
    en: 'This right no longer exists. Reload the page.',
    fr: 'Ce droit n’existe plus. Recharge la page.',
  },
  unknown_group: {
    de: 'Diese Gruppe wurde in der Cevi.DB nicht gefunden.',
    en: 'This group was not found in Cevi.DB.',
    fr: 'Ce groupe est introuvable dans Cevi.DB.',
  },
  failed: {
    de: 'Das hat nicht geklappt. Versuche es nochmals.',
    en: 'That did not work. Try again.',
    fr: 'Cela n’a pas fonctionné. Réessaie.',
  },
};

const isRefusal = (reason: unknown): reason is AccessGrantRefusal =>
  typeof reason === 'string' && reason in refusalTexts;

/** Calls an endpoint of `access-grants`; answers with its data, or with why it refused in words. */
export const requestAccessGrants = async <T>(
  url: string,
  locale: Locale,
  init?: RequestInit,
): Promise<{ data: T } | { error: string }> => {
  try {
    const response = await fetch(url, { credentials: 'include', ...init });
    const body = (await response.json()) as unknown;
    if (response.ok) return { data: body as T };
    const reason = (body as { reason?: unknown } | null)?.reason;
    return { error: refusalTexts[isRefusal(reason) ? reason : 'failed'][locale] };
  } catch {
    return { error: refusalTexts.failed[locale] };
  }
};
