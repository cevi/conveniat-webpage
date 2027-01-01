import { environmentVariables } from '@/config/environment-variables';
import { Hitobito } from '@/lib/hitobito/hitobito';
import type { Logger } from '@/lib/hitobito/types';
import type { Payload } from 'payload';

export const HITOBITO_CONFIG = {
  baseUrl: environmentVariables.NEXT_PUBLIC_HITOBITO_API_URL ?? '',
  apiToken: environmentVariables.API_TOKEN,
  tokenLayerId: environmentVariables.CEVIDB_TOKEN_LAYER_ID,
};

export async function getHitobito(payload: Payload, logger?: Logger): Promise<Hitobito> {
  const global = await payload.findGlobal({
    slug: 'registration-management',
    context: { internal: true },
  });
  const cookieValue: unknown = global.browserCookie;
  const browserCookie =
    typeof cookieValue === 'string' && cookieValue.length > 0 ? cookieValue : '';

  if (browserCookie.length === 0) {
    throw new Error(
      'No browser cookie found, please set the browser cookie in the Cevi.DB session settings',
    );
  }

  return Hitobito.create(
    {
      ...HITOBITO_CONFIG,
      browserCookie,
    },
    logger,
  );
}
