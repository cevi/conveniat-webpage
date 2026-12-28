import { OnboardingAction, OnboardingStep } from '@/features/onboarding/types';

export interface OnboardingContext {
  hasAnsweredCookieBanner: boolean;
  authStatus: 'loading' | 'authenticated' | 'unauthenticated';
  hasSkippedLogin: boolean;
  hasSkippedPush: boolean;
  pushPermission: NotificationPermission;
  hasPushSubscription: boolean;
  offlineContentHandled: boolean;
  /** The app can start without a connection: the page the entrypoint hands over to is cached. */
  hasCachedContent: boolean;
  /** The offline download ran to the end, so there is nothing left to offer. */
  hasDownloadedContent: boolean;
  hasSkippedOffline: boolean;
  isOnline: boolean;
  /** The app sent the user here because their session expired, see SESSION_EXPIRED_ENTRYPOINT. */
  isSessionExpired: boolean;
}

export interface OnboardingState {
  step: OnboardingStep;
  context: OnboardingContext;
}

export type OnboardingEvent =
  | { type: OnboardingAction.UPDATE_CONTEXT; payload: Partial<OnboardingContext> }
  | { type: OnboardingAction.EVALUATE_NEXT_STEP }
  | { type: OnboardingAction.USER_ACTION_ANSWER_COOKIES }
  | { type: OnboardingAction.USER_ACTION_SKIP_LOGIN }
  | { type: OnboardingAction.USER_ACTION_SKIP_PUSH }
  | { type: OnboardingAction.USER_ACTION_HANDLE_OFFLINE; accepted: boolean };

export const initialOnboardingContext: OnboardingContext = {
  hasAnsweredCookieBanner: false,
  authStatus: 'loading',
  hasSkippedLogin: false,
  hasSkippedPush: false,
  pushPermission: 'default',
  hasPushSubscription: false,
  offlineContentHandled: false,
  hasCachedContent: false,
  hasDownloadedContent: false,
  hasSkippedOffline: false,
  isOnline: true,
  isSessionExpired: false,
};

export const initialOnboardingState: OnboardingState = {
  step: OnboardingStep.Checking,
  context: initialOnboardingContext,
};

/**
 * Pure function to determine the next step based on the current context.
 * This encapsulates the business rules for the onboarding flow.
 */
export const determineNextStep = (
  context: OnboardingContext,
  currentStep?: OnboardingStep,
): OnboardingStep => {
  const {
    hasAnsweredCookieBanner,
    authStatus,
    hasSkippedLogin,
    hasSkippedPush,
    hasPushSubscription,
    offlineContentHandled,
    hasCachedContent,
    hasDownloadedContent,
    hasSkippedOffline,
    isOnline,
    isSessionExpired,
  } = context;

  if (!hasAnsweredCookieBanner) {
    return OnboardingStep.Initial;
  }

  if (authStatus === 'loading') {
    return OnboardingStep.Checking;
  }

  // Auth check
  const isAuth = authStatus === 'authenticated';
  // If not authenticated and hasn't skipped login, go to Login. Offline, the session request
  // fails and reports 'unauthenticated' even for a logged-in user, and the Cevi.DB login could
  // not complete anyway, so let the user through to the cached app instead. Not when the app
  // sent the user here for an expired session: that one is known, and letting them through
  // would only have the app send them back once the network answers.
  if (!isAuth && !hasSkippedLogin && (isOnline || isSessionExpired)) {
    return OnboardingStep.Login;
  }

  // Push Notification check
  // Show if: NO subscription AND NOT skipped
  const showPush = !hasPushSubscription && !hasSkippedPush;
  if (showPush) {
    return OnboardingStep.PushNotifications;
  }

  // Offer the offline download until it was handled, skipped or has run. Offline there is
  // nothing to download, so the offer waits for the connection. Once made it stays until it is
  // answered: a network lost during the download would otherwise take away the screen that says
  // it failed.
  const showOffline = !offlineContentHandled && !hasDownloadedContent && !hasSkippedOffline;
  if (showOffline && (isOnline || currentStep === OnboardingStep.OfflineContent)) {
    return OnboardingStep.OfflineContent;
  }

  // Offline, the app can only start from the cache.
  if (!isOnline && !hasCachedContent) {
    return OnboardingStep.NoInternet;
  }

  // If all checks pass, we are done
  return OnboardingStep.Loading;
};

export const onboardingReducer = (
  state: OnboardingState,
  event: OnboardingEvent,
): OnboardingState => {
  switch (event.type) {
    case OnboardingAction.UPDATE_CONTEXT: {
      const newContext = { ...state.context, ...event.payload };
      const nextStep = determineNextStep(newContext, state.step);
      return {
        step: nextStep,
        context: newContext,
      };
    }

    case OnboardingAction.EVALUATE_NEXT_STEP: {
      return {
        ...state,
        step: determineNextStep(state.context, state.step),
      };
    }

    case OnboardingAction.USER_ACTION_ANSWER_COOKIES: {
      const newContext = { ...state.context, hasAnsweredCookieBanner: true };
      return {
        step: determineNextStep(newContext),
        context: newContext,
      };
    }

    case OnboardingAction.USER_ACTION_SKIP_LOGIN: {
      const newContext = { ...state.context, hasSkippedLogin: true };
      return {
        step: determineNextStep(newContext),
        context: newContext,
      };
    }

    case OnboardingAction.USER_ACTION_SKIP_PUSH: {
      const newContext = { ...state.context, hasSkippedPush: true };
      return {
        step: determineNextStep(newContext),
        context: newContext,
      };
    }

    case OnboardingAction.USER_ACTION_HANDLE_OFFLINE: {
      const newContext = {
        ...state.context,
        offlineContentHandled: true,
        hasSkippedOffline: !event.accepted,
      };
      return {
        step: determineNextStep(newContext),
        context: newContext,
      };
    }

    default: {
      return state;
    }
  }
};
