import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type {
  AlertSetting,
  AppFeatureFlag,
  AppLandingPage,
  AppMenu,
  DonationBarometer,
  Footer,
  Header,
  SEO,
} from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import { isBuildPhase } from '@/utils/build-phase';
import { withSpan } from '@/utils/tracing-helpers';
import config from '@payload-config';
import { cacheLife, cacheTag } from 'next/cache';
import { getPayload } from 'payload';
import { cache } from 'react';

/**
 * Cached readers for the Payload globals.
 *
 * Each global is read through two layers:
 *
 * 1. A persistent `'use cache'` function, so the value survives across requests. Globals change
 *    rarely (a handful of times per camp) but were previously re-read from MongoDB on every
 *    single render — `getAppFeatureFlagsCached` alone was observed at 205ms on `/app/emergency`.
 *    Every global's `afterChange` hook calls `revalidateTag('payload')`, so an edit in the admin
 *    UI still takes effect immediately; `cacheLife` is only the upper bound if that ever fails.
 *
 * 2. A `cache()` wrapper on top for request-level memoisation, so several components asking for
 *    the same global within one render share a single cache-handler lookup.
 *
 * The build-phase guard deliberately sits in the outer layer: during `next build` there is no
 * database, and its placeholder return value must never be written to the persistent cache.
 *
 * Draft (preview) reads bypass the persistent layer entirely — preview must always show what the
 * editor just typed, never an entry that is up to an hour old.
 */

/**
 * Fetches the Footer global, cached across requests.
 *
 * This ensures that multiple components asking for the footer within the same
 * request will share the same database query result.
 */
const readFooter = async (locale: Locale): Promise<Footer> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'footer', 'global:footer');

  return await withSpan('getFooterCached', async () => {
    const payload = await getPayload({ config });
    return await payload.findGlobal({
      slug: 'footer',
      locale,
      select: {
        appNavBarMenu: true,
        minimalFooterMenu: true,
        socialLinks: true,
        sponsors: true,
      },
    });
  });
};

export const getFooterCached = cache(async (locale: Locale): Promise<Footer> => {
  if (isBuildPhase()) {
    return {} as Footer;
  }
  return await readFooter(locale);
});

/**
 * Fetches the Header global, cached across requests.
 */
const queryHeader = async (locale: Locale, draft: boolean): Promise<Header> => {
  const payload = await getPayload({ config });
  return await payload.findGlobal({
    slug: 'header',
    locale,
    draft,
    select: {
      mainMenu: true,
    },
  });
};

const readHeader = async (locale: Locale): Promise<Header> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'header', 'global:header');

  return await withSpan('getHeaderCached', async () => await queryHeader(locale, false));
};

export const getHeaderCached = cache(
  async (locale: Locale, draft: boolean = false): Promise<Header> => {
    if (isBuildPhase()) {
      return {} as Header;
    }
    // Preview reads must reflect unpublished edits immediately, so they skip the persistent cache.
    if (draft) {
      return await withSpan('getHeaderCached', async () => await queryHeader(locale, true));
    }
    return await readHeader(locale);
  },
);

/**
 * Fetches the SEO global, cached across requests.
 */
const readSEO = async (): Promise<SEO> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'seo', 'global:SEO');

  return await withSpan('getSEOCached', async () => {
    const payload = await getPayload({ config });
    return await payload.findGlobal({
      slug: 'SEO',
      select: {
        defaultTitle: true,
        defaultDescription: true,
        defaultKeywords: true,
        publisher: true,
        googleSearchConsoleVerification: true,
      },
    });
  });
};

export const getSEOCached = cache(async (): Promise<SEO> => {
  if (isBuildPhase()) {
    return {} as SEO;
  }
  return await readSEO();
});

/**
 * Fetches the Alert Settings global, cached across requests.
 */
const queryAlertSettings = async (
  locale: Locale,
  draft: boolean,
  fallbackLocale: Locale,
): Promise<AlertSetting> => {
  const payload = await getPayload({ config });
  return await payload.findGlobal({
    slug: 'alert_settings',
    locale,
    draft,
    fallbackLocale,
    select: {
      callAfterAlert: true,
      openChatAfterAlert: true,
      questions: true,
      finalResponseMessage: true,
      emergencyPhoneNumber: true,
    },
  });
};

const readAlertSettings = async (locale: Locale, fallbackLocale: Locale): Promise<AlertSetting> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'alert-settings', 'global:alert_settings');

  return await withSpan(
    'getAlertSettingsCached',
    async () => await queryAlertSettings(locale, false, fallbackLocale),
  );
};

export const getAlertSettingsCached = cache(
  async (
    locale: Locale,
    draft: boolean = false,
    fallbackLocale: Locale = 'de',
  ): Promise<AlertSetting> => {
    if (isBuildPhase()) {
      return {} as AlertSetting;
    }
    // Preview reads must reflect unpublished edits immediately, so they skip the persistent cache.
    if (draft) {
      return await withSpan(
        'getAlertSettingsCached',
        async () => await queryAlertSettings(locale, true, fallbackLocale),
      );
    }
    return await readAlertSettings(locale, fallbackLocale);
  },
);

/**
 * Fetches the App Feature Flags global, cached across requests.
 *
 * Returns the menu-visibility toggles (helper shifts, image upload, reservations).
 */
type AppFeatureFlags = Pick<
  AppFeatureFlag,
  | 'helperShiftsEnabled'
  | 'hideFullHelperShifts'
  | 'imageUploadEnabled'
  | 'photoContestEnabled'
  | 'reservationsEnabled'
  | 'forumEnabled'
>;

const readAppFeatureFlags = async (): Promise<AppFeatureFlags> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'app-feature-flags', 'global:app-feature-flags');

  return await withSpan('getAppFeatureFlagsCached', async () => {
    const payload = await getPayload({ config });
    return await payload.findGlobal({
      slug: 'app-feature-flags',
      select: {
        helperShiftsEnabled: true,
        hideFullHelperShifts: true,
        imageUploadEnabled: true,
        photoContestEnabled: true,
        reservationsEnabled: true,
        forumEnabled: true,
      },
    });
  });
};

export const getAppFeatureFlagsCached = cache(async (): Promise<AppFeatureFlags> => {
  if (isBuildPhase()) {
    return {
      helperShiftsEnabled: false,
      hideFullHelperShifts: true,
      imageUploadEnabled: false,
      photoContestEnabled: false,
      reservationsEnabled: false,
      forumEnabled: false,
    };
  }
  return await readAppFeatureFlags();
});

/**
 * Fetches the App Landing Page global, cached across requests.
 *
 * Returns the dashboard title, optional welcome content blocks, the showNow and
 * showActionCards toggles and the default tiles of the Schnellzugriff.
 */
type AppLandingPageContent = Pick<
  AppLandingPage,
  'title' | 'pageContent' | 'showNow' | 'showActionCards' | 'defaultQuickAccessTiles'
>;

const queryAppLandingPage = async (
  locale: Locale,
  draft: boolean,
): Promise<AppLandingPageContent> => {
  const payload = await getPayload({ config });
  const read = async (language: Locale): Promise<AppLandingPageContent> =>
    await payload.findGlobal({
      slug: 'app-landing-page',
      locale: language,
      fallbackLocale: LOCALE.DE,
      draft,
      select: {
        title: true,
        pageContent: true,
        showNow: true,
        showActionCards: true,
        defaultQuickAccessTiles: true,
      },
    });

  const landingPage = await read(locale);
  if (locale === LOCALE.DE || (landingPage.pageContent ?? []).length > 0) return landingPage;
  // A language saved without welcome content holds an empty list, which `fallbackLocale` takes
  // for content.
  const { pageContent } = await read(LOCALE.DE);
  return { ...landingPage, pageContent: pageContent ?? [] };
};

const readAppLandingPage = async (locale: Locale): Promise<AppLandingPageContent> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'app-landing-page', 'global:app-landing-page');

  return await withSpan(
    'getAppLandingPageCached',
    async () => await queryAppLandingPage(locale, false),
  );
};

export const getAppLandingPageCached = cache(
  async (locale: Locale, draft: boolean = false): Promise<AppLandingPageContent> => {
    if (isBuildPhase()) {
      return { title: '', showActionCards: false, defaultQuickAccessTiles: [] };
    }
    // Preview reads must reflect unpublished edits immediately, so they skip the persistent cache.
    if (draft) {
      return await withSpan(
        'getAppLandingPageCached',
        async () => await queryAppLandingPage(locale, true),
      );
    }
    return await readAppLandingPage(locale);
  },
);

/**
 * Fetches the groups of the app's menu, cached across requests. A text the editors left out in a
 * language is the German one.
 */
const readAppMenu = async (locale: Locale): Promise<Pick<AppMenu, 'groups'>> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'app-menu', 'global:app-menu');

  return await withSpan('getAppMenuCached', async () => {
    const payload = await getPayload({ config });
    return await payload.findGlobal({
      slug: 'app-menu',
      locale,
      fallbackLocale: LOCALE.DE,
      select: { groups: true },
    });
  });
};

export const getAppMenuCached = cache(async (locale: Locale): Promise<Pick<AppMenu, 'groups'>> => {
  if (isBuildPhase()) {
    return {};
  }
  return await readAppMenu(locale);
});

/**
 * Fetches the Donation Barometer global, cached across requests.
 *
 * The global carries no drafts, so there is no preview bypass here: an edit in
 * the admin UI expires the entry through the `afterChange` hook and the next
 * render, preview or not, reads the new figure.
 */
const readDonationBarometer = async (locale: Locale): Promise<DonationBarometer> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', 'donation-barometer', 'global:donation-barometer');

  return await withSpan('getDonationBarometerCached', async () => {
    const payload = await getPayload({ config });
    return await payload.findGlobal({
      slug: 'donation-barometer',
      locale,
      select: {
        goalAmount: true,
        raisedAmount: true,
        lastUpdated: true,
        milestones: true,
      },
    });
  });
};

export const getDonationBarometerCached = cache(
  async (locale: Locale): Promise<DonationBarometer> => {
    if (isBuildPhase()) {
      return {} as DonationBarometer;
    }
    return await readDonationBarometer(locale);
  },
);
