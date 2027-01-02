import {
  getAppFeatureFlagsCached,
  getAppLandingPageCached,
} from '@/features/payload-cms/api/cached-globals';
import { defaultQuickAccessOf } from '@/features/settings/quick-access';
import { createTRPCRouter, publicProcedure } from '@/trpc/init';
import { z } from 'zod';

/**
 * Router exposing the CMS-managed app content that the client renders directly.
 *
 * These queries are consumed by client components backed by the persisted
 * react-query cache. That way the dashboard can render its last known content
 * instantly on navigation and revalidate in the background instead of showing
 * a loading skeleton on every visit.
 */
export const appContentRouter = createTRPCRouter({
  /**
   * Configuration of the app dashboard: whether "Jetzt" and the action cards are shown, which
   * of them in what order for a user without a choice of their own, and the
   * feature flags deciding which cards exist. The landing page title is read
   * by the header on the server, see `PageTitle`.
   *
   * The welcome content blocks are intentionally not part of this payload:
   * they are rendered on the server since content blocks may require server
   * only data access.
   *
   * The locale is an explicit input (instead of being read from the cookie via
   * the context) so that the persisted client cache is scoped per locale.
   */
  getDashboardConfig: publicProcedure
    .input(z.object({ locale: z.enum(['en', 'de', 'fr']) }))
    .query(async ({ input }) => {
      const { locale } = input;

      const [landingPage, featureFlags] = await Promise.all([
        getAppLandingPageCached(locale),
        getAppFeatureFlagsCached(),
      ]);

      return {
        // a landing page saved before the switch existed shows the section
        showNow: landingPage.showNow !== false,
        showActionCards: landingPage.showActionCards ?? false,
        defaultQuickAccess: [...defaultQuickAccessOf(landingPage.defaultQuickAccessTiles)],
        // a flag that has never been set explicitly counts as enabled
        featureFlags: {
          helperShiftsEnabled: featureFlags.helperShiftsEnabled !== false,
          imageUploadEnabled: featureFlags.imageUploadEnabled !== false,
          photoContestEnabled: featureFlags.photoContestEnabled !== false,
          reservationsEnabled: featureFlags.reservationsEnabled !== false,
          forumEnabled: featureFlags.forumEnabled !== false,
        },
      };
    }),
});
