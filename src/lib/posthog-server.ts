import { environmentVariables } from '@/config/environment-variables';
import { createLogger } from '@/utils/server-logger';
import { PostHog } from 'posthog-node';

let posthogInstance: PostHog | undefined;

export const getPostHogServer = (): PostHog | undefined => {
  if (environmentVariables.NEXT_PUBLIC_POSTHOG_KEY === undefined) {
    return undefined;
  }

  if (posthogInstance === undefined) {
    posthogInstance = new PostHog(environmentVariables.NEXT_PUBLIC_POSTHOG_KEY, {
      host: environmentVariables.NEXT_PUBLIC_POSTHOG_HOST,
      flushAt: 1,
      flushInterval: 0,
    });
    // `flush()` never rejects: events PostHog could not deliver are reported here, and are lost.
    const logger = createLogger('posthog');
    posthogInstance.on('error', (error: unknown) => {
      logger.warn('PostHog could not deliver events', { error });
    });
  }
  return posthogInstance;
};
