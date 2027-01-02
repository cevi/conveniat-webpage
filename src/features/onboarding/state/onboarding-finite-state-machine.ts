import { OnboardingAction, OnboardingStep } from '@/features/onboarding/types';

export interface OnboardingContext {
  hasAnsweredCookieBanner: boolean;
  /** `unknown` while the server does not say whether there is a session. */
  authStatus: 'loading' | 'authenticated' | 'unauthenticated' | 'unknown';
  hasSkippedLogin: boolean;
  /** The push step was answered on this device, with push or without. */
  hasAnsweredPush: boolean;
  /** The browser has not said yet whether it holds a subscription. */
  isCheckingPush: boolean;
  hasPushSubscription: boolean;
  /** There is a number of the Einsatzzentrale to save; false until the server named it. */
  hasEmergencyNumber: boolean;
  /** The step that offers that number for the address book was answered, saved or not. */
  hasAnsweredEmergencyContact: boolean;
  /** The step that asks for the user's own number was answered, with a number or without. */
  hasAnsweredOwnNumber: boolean;
  offlineContentHandled: boolean;
  /** The app can start without a connection: the page the entrypoint hands over to is cached. */
  hasCachedContent: boolean;
  /** The offline download ran to the end, so there is nothing left to offer. */
  hasDownloadedContent: boolean;
  isOnline: boolean;
  /** The app sent the user here because their session expired, see `expiredSessionEntrypoint`. */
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
  | { type: OnboardingAction.USER_ACTION_ANSWER_PUSH }
  | { type: OnboardingAction.USER_ACTION_ANSWER_EMERGENCY_CONTACT }
  | { type: OnboardingAction.USER_ACTION_ANSWER_OWN_NUMBER }
  | { type: OnboardingAction.USER_ACTION_HANDLE_OFFLINE };

export const initialOnboardingContext: OnboardingContext = {
  hasAnsweredCookieBanner: false,
  authStatus: 'loading',
  hasSkippedLogin: false,
  hasAnsweredPush: false,
  isCheckingPush: false,
  hasPushSubscription: false,
  hasEmergencyNumber: false,
  hasAnsweredEmergencyContact: false,
  hasAnsweredOwnNumber: false,
  offlineContentHandled: false,
  hasCachedContent: false,
  hasDownloadedContent: false,
  isOnline: true,
  isSessionExpired: false,
};

export const initialOnboardingState: OnboardingState = {
  step: OnboardingStep.Checking,
  context: initialOnboardingContext,
};

/**
 * The two steps for the emergency, or undefined when neither is left. They belong to an onboarding
 * that still has its last step ahead: whoever finished one starts the app without being asked, for
 * example from the push of an emergency.
 */
const nextEmergencyStep = (
  context: OnboardingContext,
  currentStep: OnboardingStep,
): OnboardingStep | undefined => {
  const wantsContact = !context.hasAnsweredEmergencyContact;
  const wantsOwnNumber = context.authStatus === 'authenticated' && !context.hasAnsweredOwnNumber;

  if (wantsContact && currentStep === OnboardingStep.EmergencyContact) return currentStep;
  if (wantsOwnNumber && currentStep === OnboardingStep.OwnNumber) return currentStep;
  // a late answer of the server must not take the download away from under the user
  if (!context.isOnline || currentStep === OnboardingStep.OfflineContent) return undefined;
  if (wantsContact && context.hasEmergencyNumber) return OnboardingStep.EmergencyContact;
  return wantsOwnNumber ? OnboardingStep.OwnNumber : undefined;
};

/**
 * Pure function to determine the next step based on the current context.
 * This encapsulates the business rules for the onboarding flow.
 *
 * @param currentStep the step on screen. From the push step on, a step stays until it is
 *   answered: a short loss of the connection, or a subscription the server has not confirmed yet,
 *   must not take them away from under the user.
 */
export const determineNextStep = (
  context: OnboardingContext,
  currentStep: OnboardingStep = OnboardingStep.Checking,
): OnboardingStep => {
  const {
    hasAnsweredCookieBanner,
    authStatus,
    hasSkippedLogin,
    hasAnsweredPush,
    isCheckingPush,
    hasPushSubscription,
    offlineContentHandled,
    hasCachedContent,
    hasDownloadedContent,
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
    // A server that does not answer cannot log anybody in either, and offering the login would
    // tell a logged-in user they are not.
    if (authStatus === 'unknown' && !isSessionExpired) {
      return hasCachedContent ? OnboardingStep.Loading : OnboardingStep.ServerUnreachable;
    }
    return OnboardingStep.Login;
  }

  // Ask for push once. A subscription belongs to an account and is stored by the server, so a
  // guest is not asked, and neither is anybody offline.
  if (isAuth && !hasAnsweredPush) {
    if (currentStep === OnboardingStep.PushNotifications) return currentStep;
    if (isOnline && isCheckingPush) return OnboardingStep.Checking;
    if (isOnline && !hasPushSubscription) return OnboardingStep.PushNotifications;
  }

  // Offer the offline download until it was answered or has run. Offline there is
  // nothing to download, so the offer waits for the connection.
  const showOffline = !offlineContentHandled && !hasDownloadedContent;
  if (showOffline) {
    const emergencyStep = nextEmergencyStep(context, currentStep);
    if (emergencyStep !== undefined) return emergencyStep;
  }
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
        step: determineNextStep(newContext, state.step),
        context: newContext,
      };
    }

    case OnboardingAction.USER_ACTION_SKIP_LOGIN: {
      const newContext = { ...state.context, hasSkippedLogin: true };
      return {
        step: determineNextStep(newContext, state.step),
        context: newContext,
      };
    }

    case OnboardingAction.USER_ACTION_ANSWER_PUSH: {
      const newContext = { ...state.context, hasAnsweredPush: true };
      return {
        step: determineNextStep(newContext, state.step),
        context: newContext,
      };
    }

    case OnboardingAction.USER_ACTION_ANSWER_EMERGENCY_CONTACT: {
      const newContext = { ...state.context, hasAnsweredEmergencyContact: true };
      return {
        step: determineNextStep(newContext, state.step),
        context: newContext,
      };
    }

    case OnboardingAction.USER_ACTION_ANSWER_OWN_NUMBER: {
      const newContext = { ...state.context, hasAnsweredOwnNumber: true };
      return {
        step: determineNextStep(newContext, state.step),
        context: newContext,
      };
    }

    case OnboardingAction.USER_ACTION_HANDLE_OFFLINE: {
      const newContext = {
        ...state.context,
        offlineContentHandled: true,
      };
      return {
        step: determineNextStep(newContext, state.step),
        context: newContext,
      };
    }

    default: {
      return state;
    }
  }
};
