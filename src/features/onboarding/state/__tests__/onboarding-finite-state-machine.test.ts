import type { OnboardingContext } from '@/features/onboarding/state/onboarding-finite-state-machine';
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

    it('goes past the push step for a guest, who has no account to store a subscription for', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'unauthenticated',
        hasSkippedLogin: true,
      });
      expect(step).toBe(OnboardingStep.OfflineContent);
    });

    it('still offers the download to a user who only has the dashboard cached', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated',
        hasAnsweredOwnNumber: true,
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

    it('asks a logged-in user for push, but not while the connection is gone', () => {
      const context = {
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated' as const,
        hasCachedContent: true,
      };
      expect(determineNextStep(context)).toBe(OnboardingStep.PushNotifications);
      expect(determineNextStep({ ...context, isOnline: false })).toBe(OnboardingStep.Loading);
    });

    it('should return OfflineContent if push is handled (skipped) and offline not handled', () => {
      const step = determineNextStep({
        ...initialOnboardingContext,
        hasAnsweredCookieBanner: true,
        authStatus: 'authenticated', // or unauthenticated + skipped
        hasAnsweredOwnNumber: true,
        hasPushSubscription: false,
        hasAnsweredPush: true,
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

  describe('the steps for the emergency', () => {
    const context: OnboardingContext = {
      ...initialOnboardingContext,
      hasAnsweredCookieBanner: true,
      authStatus: 'authenticated',
      hasAnsweredPush: true,
      hasEmergencyNumber: true,
    };

    it('offer the emergency number, then ask for the own one, then the download', () => {
      const contact = onboardingReducer(initialOnboardingState, {
        type: OnboardingAction.UPDATE_CONTEXT,
        payload: context,
      });
      expect(contact.step).toBe(OnboardingStep.EmergencyContact);

      const ownNumber = onboardingReducer(contact, {
        type: OnboardingAction.USER_ACTION_ANSWER_EMERGENCY_CONTACT,
      });
      expect(ownNumber.step).toBe(OnboardingStep.OwnNumber);

      const download = onboardingReducer(ownNumber, {
        type: OnboardingAction.USER_ACTION_ANSWER_OWN_NUMBER,
      });
      expect(download.step).toBe(OnboardingStep.OfflineContent);
    });

    it('ask a guest for no number, whose alarm would reach nobody', () => {
      const guest = { ...context, authStatus: 'unauthenticated' as const, hasSkippedLogin: true };
      expect(determineNextStep(guest)).toBe(OnboardingStep.EmergencyContact);
      expect(determineNextStep({ ...guest, hasAnsweredEmergencyContact: true })).toBe(
        OnboardingStep.OfflineContent,
      );
    });

    it('offer no contact while there is no number to save', () => {
      expect(determineNextStep({ ...context, hasEmergencyNumber: false })).toBe(
        OnboardingStep.OwnNumber,
      );
    });

    it('hold nobody up who is through the onboarding, or offline', () => {
      const isThrough = { ...context, offlineContentHandled: true, hasCachedContent: true };
      expect(determineNextStep(isThrough)).toBe(OnboardingStep.Loading);
      const isOffline = { ...context, hasCachedContent: true, isOnline: false };
      expect(determineNextStep(isOffline)).toBe(OnboardingStep.Loading);
    });

    it('stay on screen when the connection drops, and never interrupt a later step', () => {
      const isOffline = { ...context, isOnline: false };
      for (const step of [OnboardingStep.EmergencyContact, OnboardingStep.OwnNumber]) {
        expect(determineNextStep(isOffline, step)).toBe(step);
      }
      expect(determineNextStep(context, OnboardingStep.OwnNumber)).toBe(OnboardingStep.OwnNumber);
      expect(determineNextStep(context, OnboardingStep.OfflineContent)).toBe(
        OnboardingStep.OfflineContent,
      );
    });
  });

  describe('while the server or the connection fails', () => {
    const online = { ...initialOnboardingContext, hasAnsweredCookieBanner: true };

    it('says the server is unreachable instead of asking a logged-in user to log in', () => {
      expect(determineNextStep({ ...online, authStatus: 'unknown' })).toBe(
        OnboardingStep.ServerUnreachable,
      );
    });

    it('opens the cached app when the server does not answer', () => {
      expect(determineNextStep({ ...online, authStatus: 'unknown', hasCachedContent: true })).toBe(
        OnboardingStep.Loading,
      );
    });

    it('keeps the login for a session known to have expired', () => {
      expect(determineNextStep({ ...online, authStatus: 'unknown', isSessionExpired: true })).toBe(
        OnboardingStep.Login,
      );
    });

    it('lets a guest go on, who needs no session', () => {
      expect(determineNextStep({ ...online, authStatus: 'unknown', hasSkippedLogin: true })).toBe(
        OnboardingStep.OfflineContent,
      );
    });

    it.each([
      ['push', OnboardingStep.PushNotifications, {}],
      ['download', OnboardingStep.OfflineContent, { hasAnsweredPush: true }],
    ])('keeps the %s step on screen when the connection drops', (_name, step, answered) => {
      const context = {
        ...online,
        ...answered,
        authStatus: 'authenticated' as const,
        hasCachedContent: true,
      };
      const state = onboardingReducer(
        { step, context },
        { type: OnboardingAction.UPDATE_CONTEXT, payload: { isOnline: false } },
      );
      expect(state.step).toBe(step);
    });

    it('stays on the push step until the server has stored the subscription', () => {
      const context = { ...online, authStatus: 'authenticated' as const };
      const state = onboardingReducer(
        { step: OnboardingStep.PushNotifications, context },
        { type: OnboardingAction.UPDATE_CONTEXT, payload: { hasPushSubscription: true } },
      );
      expect(state.step).toBe(OnboardingStep.PushNotifications);
    });

    it('waits for the browser before it asks somebody who may already have push', () => {
      const context = { ...online, authStatus: 'authenticated' as const, isCheckingPush: true };
      expect(determineNextStep(context)).toBe(OnboardingStep.Checking);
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
      // the server stores no subscription without an account, so a guest is not asked for push
      expect(newState.step).toBe(OnboardingStep.OfflineContent);
    });

    it('should handle USER_ACTION_ANSWER_PUSH', () => {
      const startState = {
        step: OnboardingStep.PushNotifications,
        context: {
          ...initialOnboardingContext,
          hasAnsweredCookieBanner: true,
          authStatus: 'authenticated' as const,
          hasAnsweredOwnNumber: true,
          hasSkippedLogin: false,
          hasPushSubscription: false,
          // Assuming default permissions
        },
      };

      const newState = onboardingReducer(startState, {
        type: OnboardingAction.USER_ACTION_ANSWER_PUSH,
      });
      expect(newState.context.hasAnsweredPush).toBe(true);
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
        hasAnsweredOwnNumber: true,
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
