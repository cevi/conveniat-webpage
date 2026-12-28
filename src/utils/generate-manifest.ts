import { environmentVariables } from '@/config/environment-variables';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { manifestIconDefinitions } from '@/utils/icon-definitions';
import { createLogger } from '@/utils/server-logger';
import { withSpan } from '@/utils/tracing-helpers';
import config from '@payload-config';
import type { MetadataRoute } from 'next';
import { cacheLife, cacheTag } from 'next/cache';
import { getPayload } from 'payload';

const logger = createLogger('manifest');

/**
 *
 * Configures the manifest for the PWA
 *
 * @returns {MetadataRoute.Manifest} The manifest configuration for the PWA
 *
 * @see https://whatpwacando.today/ Capabilities of PWAs
 */
export const cachedManifestGenerator = async (): Promise<MetadataRoute.Manifest> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'global:PWA');

  return await withSpan('cachedManifestGenerator', async () => {
    logger.debug('Generating manifest');
    const payload = await getPayload({ config });

    const pwaGlobal = await payload.findGlobal({
      slug: 'PWA',
    });

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!pwaGlobal) {
      throw new Error('PWA global configuration not found');
    }

    const { appName, appShortName, appDescription } = pwaGlobal;
    return {
      name: appName,
      short_name: appShortName,
      description: appDescription,
      id: '/',
      start_url: environmentVariables.APP_HOST_URL + '/entrypoint?app-mode=true', // navigates to the app entrypoint on launch
      categories: ['kids', 'social', 'news'],
      //  it follows a pre-defined fallback chain: standalone → minimal-ui
      display: 'standalone',
      display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
      launch_handler: {
        client_mode: 'auto',
      },
      protocol_handlers: [
        {
          protocol: 'web+conveniat',
          url: '/entrypoint?app-mode=true&protocol=%s',
        },
      ],
      url_handlers: [{ origin: environmentVariables.APP_HOST_URL }],
      background_color: '#f8fafc',
      theme_color: '#FFF',
      icons: manifestIconDefinitions,
      // The one screenshot this deployment has, a phone one, at its real dimensions. `sizes:
      // 'any'` describes a vector image, and the portrait file declared as `wide` stood in for a
      // landscape screenshot that does not exist; both made Chrome drop the entry (#2193).
      screenshots: [
        {
          src: '/screenshots/main-screenshot.png',
          sizes: '1165x2526',
          type: 'image/png',
          form_factor: 'narrow',
        },
      ],
      dir: 'ltr',
      lang: LOCALE.DE, // TODO: how to support multiple languages?
      orientation: 'portrait-primary',
      scope: '/',
      prefer_related_applications: false,
      share_target: {
        action: '/entrypoint?app-mode=true',
        method: 'GET',
        enctype: 'application/x-www-form-urlencoded',
        params: {
          title: 'title',
          text: 'text',
          url: 'url',
        },
      },
    };
  });
};
