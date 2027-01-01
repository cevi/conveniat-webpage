import { loadPostHog } from '@/lib/posthog-client';
import {
  attemptMixedBuildRecovery,
  attemptStaleBundleRecovery,
} from '@/utils/chunk-error-recovery';

/**
 * Reports an error that an error page caught to PostHog, whose own handler only sees uncaught
 * ones, and then recovers from an outdated build.
 *
 * A chunk this bundle needs but the current deployment no longer serves makes the error page a
 * dead end: a retry runs into the same missing module. The page reloads onto the current build
 * instead, after the report, so the skew stays visible in PostHog.
 *
 * @param error the thrown value
 * @param properties further properties of the PostHog event
 */
export const reportPageError = (error: unknown, properties?: Record<string, unknown>): void => {
  // a page that fails while it starts gets here before the client is initialised
  void loadPostHog()
    .then((posthog) => posthog?.captureException(error, properties))
    .catch((error_: unknown) => console.error('Failed to capture error with PostHog', error_))
    .finally(() => {
      // a chunk of an older build in this page fails with an ordinary-looking error
      if (!attemptStaleBundleRecovery(error)) void attemptMixedBuildRecovery(error);
    });
};
