import {
  determineNextStep,
  initialOnboardingContext,
  initialOnboardingState,
  onboardingReducer,
} from '@/features/onboarding/state/onboarding-finite-state-machine';
import { OnboardingAction, OnboardingStep } from '@/features/onboarding/types';

describe('Onboarding Finite State Machine', () => {
  describe('determineNextStep', () => {
    it('should return Initial if cookie banner not accepted', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: false,
      });
      expect(step).toBe(OnboardingStep.Initial);
    });

    it('should return Checking if auth is loading', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'loading',
      });
      expect(step).toBe(OnboardingStep.Checking);
    });

    it('should return Login if not authenticated and not skipped', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'unauthenticated',
        hasSkippedLogin: false,
      });
      expect(step).toBe(OnboardingStep.Login);
    });

    it('does not ask an offline user to log in and opens the cached app instead', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'unauthenticated',
        hasSkippedLogin: false,
        hasPushSubscription: true,
        hasCachedContent: true,
        isOnline: false,
      });
      expect(step).toBe(OnboardingStep.Loading);
    });

    it('keeps a user whose session expired on the login while the network does not answer', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'unauthenticated',
        hasSkippedLogin: false,
        hasPushSubscription: true,
        hasCachedContent: true,
        isOnline: false,
        isSessionExpired: true,
      });
      expect(step).toBe(OnboardingStep.Login);
    });

    it('shows NoInternet instead of Login to an offline user without cached content', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'unauthenticated',
        hasSkippedLogin: false,
        hasPushSubscription: true,
        hasCachedContent: false,
        isOnline: false,
      });
      expect(step).toBe(OnboardingStep.NoInternet);
    });

    it('asks for login again once the device is back online', () => {
      const offlineState = onboardingReducer(initialOnboardingState, {
        type: OnboardingAction.UPDATE_CONTEXT,
        payload: {
          hasAnsweredCookieBanner: true,
          authStatus: 'unauthenticated',
          hasPushSubscription: true,
          hasCachedContent: true,
          isOnline: false,
        },
      });
      expect(offlineState.step).toBe(OnboardingStep.Loading);

      const onlineState = onboardingReducer(offlineState, {
        type: OnboardingAction.UPDATE_CONTEXT,
        payload: { isOnline: true },
      });
      expect(onlineState.step).toBe(OnboardingStep.Login);
    });

    it('should return PushNotifications if authenticated (skip login not needed) and no subscription', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated',
        hasPushSubscription: false,
      });
      expect(step).toBe(OnboardingStep.PushNotifications);
    });

    it('should return PushNotifications if unauthenticated but skipped login', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'unauthenticated',
        hasSkippedLogin: true,
      });
      expect(step).toBe(OnboardingStep.PushNotifications);
    });

    it('still offers the download to a user who only has the dashboard cached', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated',
        hasPushSubscription: true,
        hasCachedContent: true,
        hasDownloadedContent: false,
      });
      expect(step).toBe(OnboardingStep.OfflineContent);
    });

    it('does not offer the download again once it has run', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated',
        hasPushSubscription: true,
        hasCachedContent: true,
        hasDownloadedContent: true,
      });
      expect(step).toBe(OnboardingStep.Loading);
    });

    it('opens the cached app offline instead of offering a download it cannot run', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated',
        hasPushSubscription: true,
        hasCachedContent: true,
        hasDownloadedContent: false,
        isOnline: false,
      });
      expect(step).toBe(OnboardingStep.Loading);
    });

    it('keeps the download screen when the network is lost during the download', () => {
      const context = {
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated' as const,
        hasSkippedPush: true,
      };
      const downloading = { step: OnboardingStep.OfflineContent, context };

      const offline = onboardingReducer(downloading, {
        type: OnboardingAction.UPDATE_CONTEXT,
        payload: { isOnline: false },
      });
      expect(offline.step).toBe(OnboardingStep.OfflineContent);

      // and "not now" still leads out of it
      const declined = onboardingReducer(offline, {
        type: OnboardingAction.USER_ACTION_HANDLE_OFFLINE,
        accepted: false,
      });
      expect(declined.step).toBe(OnboardingStep.NoInternet);
    });

    it('should return OfflineContent if push is handled (skipped) and offline not handled', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated', // or unauthenticated + skipped
        hasPushSubscription: false,
        hasSkippedPush: true,
        offlineContentHandled: false,
        hasCachedContent: false,
      });
      expect(step).toBe(OnboardingStep.OfflineContent);
    });

    it('should return Loading if everything is handled', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated',
        hasPushSubscription: true,
        offlineContentHandled: true,
      });
      expect(step).toBe(OnboardingStep.Loading);
    });
  });

  describe('onboardingReducer', () => {
    it('should handle USER_ACTION_ANSWER_COOKIES', () => {
      const state = onboardingReducer(initialOnboardingState, {
        type: OnboardingAction.USER_ACTION_ANSWER_COOKIES,
      });
      expect(state.context.hasAnsweredCookieBanner).toBe(true);
      // Expected next step depends on auth, which defaults to loading
      expect(state.step).toBe(OnboardingStep.Checking);
    });

    it('transition to Login when auth finishes and is unauthenticated', () => {
      const startState = {
        step: OnboardingStep.Checking,
        context: {
          ...initialOnboardingContext,
          hasAnsweredCookieBanner: true,
          authStatus: 'loading' as const,
        },
      };

      const newState = onboardingReducer(startState, {
        type: OnboardingAction.UPDATE_CONTEXT,
        payload: { authStatus: 'unauthenticated' },
      });

      expect(newState.step).toBe(OnboardingStep.Login);
    });

    it('should handle USER_ACTION_SKIP_LOGIN', () => {
      const startState = {
        step: OnboardingStep.Login,
        context: {
          ...initialOnboardingContext,
          hasAnsweredCookieBanner: true,
          authStatus: 'unauthenticated' as const,
        },
      };

      const newState = onboardingReducer(startState, {
        type: OnboardingAction.USER_ACTION_SKIP_LOGIN,
      });
      expect(newState.context.hasSkippedLogin).toBe(true);
      expect(newState.step).toBe(OnboardingStep.PushNotifications);
    });

    it('should handle USER_ACTION_SKIP_PUSH', () => {
      const startState = {
        step: OnboardingStep.PushNotifications,
        context: {
          ...initialOnboardingContext,
          hasAnsweredCookieBanner: true,
          authStatus: 'authenticated' as const,
          hasSkippedLogin: false,
          hasPushSubscription: false,
          // Assuming default permissions
        },
      };

      const newState = onboardingReducer(startState, {
        type: OnboardingAction.USER_ACTION_SKIP_PUSH,
      });
      expect(newState.context.hasSkippedPush).toBe(true);
      expect(newState.step).toBe(OnboardingStep.OfflineContent);
    });

    it('should handle USER_ACTION_HANDLE_OFFLINE', () => {
      const startState = {
        step: OnboardingStep.OfflineContent,
        context: {
          ...initialOnboardingContext,
          hasAnsweredCookieBanner: true,
          authStatus: 'authenticated' as const,
          hasPushSubscription: true, // skipped past push
          offlineContentHandled: false,
        },
      };

      const newState = onboardingReducer(startState, {
        type: OnboardingAction.USER_ACTION_HANDLE_OFFLINE,
        accepted: true,
      });
      expect(newState.context.offlineContentHandled).toBe(true);
      expect(newState.step).toBe(OnboardingStep.Loading);
    });
  });

  describe('Edge Cases & Failures', () => {
    it('should fallback correctly if SW cache check fails (defaults remain false)', () => {
      // If cache check fails, hasCachedContent remains false.
      // This should lead to OfflineContent step if not handled.
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated',
        hasPushSubscription: true,
        offlineContentHandled: false,
        hasCachedContent: false, // failed to find content
      });
      expect(step).toBe(OnboardingStep.OfflineContent);
    });

    it('should proceed if the offline download ran even if not handled explicitly in DB', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated',
        hasPushSubscription: true,
        offlineContentHandled: false,
        hasCachedContent: true,
        hasDownloadedContent: true, // the service worker's "download done" flag
      });
      expect(step).toBe(OnboardingStep.Loading);
    });
  });
});
