'use client';

import { useNativePushSubscriptionStatus } from '@/features/onboarding/hooks/use-native-push-subscription-status';
import { useOnboardingAuthStatus } from '@/features/onboarding/hooks/use-onboarding-auth-status';
import { useOnboardingLocale } from '@/features/onboarding/hooks/use-onboarding-locale';
import { useOnboardingStorage } from '@/features/onboarding/hooks/use-onboarding-storage';
import {
  initialOnboardingState,
  onboardingReducer,
} from '@/features/onboarding/state/onboarding-finite-state-machine';
import { OnboardingAction, OnboardingStep } from '@/features/onboarding/types';
import { extractTargetUrl } from '@/hooks/use-native-push';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { usePushNavigation } from '@/hooks/use-push-navigation';
import { usePushNotificationState } from '@/hooks/use-push-notification-state';
import { forgetOnboardingComplete, rememberOnboardingComplete } from '@/lib/onboarding-complete';
import { readPreference, writePreference } from '@/lib/preferences';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { Cookie } from '@/types/types';
import { getAnalyticsConsent } from '@/utils/analytics-consent';
import { isSafariOnAppleDevice } from '@/utils/browser-detection';
import { isCookieTrue } from '@/utils/cookie-utils';
import { DesignCodes, DesignModeTriggers } from '@/utils/design-codes';
import type { EmergencyContact } from '@/utils/emergency-contact';
import { handleSkipLogin as skipLoginUtil } from '@/utils/login-handler';
import { resolveSameOriginPath } from '@/utils/push-target';
import { isNativeAppWebView } from '@/utils/standalone-check';
import Cookies from 'js-cookie';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';

const NO_CONTACTS: EmergencyContact[] = [];

export const useOnboarding = (): UseOnboardingReturn => {
  const [state, dispatch] = useReducer(onboardingReducer, initialOnboardingState);
  const { step: onboardingStep } = state;

  // 1. Locale Logic
  const { locale, handleLanguageChange } = useOnboardingLocale(onboardingStep);

  // 2. Storage Logic (DB & Cache)
  const { hasCachedContent, hasDownloadedContent } = useOnboardingStorage();

  const handleOfflineContent = useCallback((): void => {
    writePreference('offline-content-handled', true);
    dispatch({ type: OnboardingAction.USER_ACTION_HANDLE_OFFLINE });
  }, []);

  // Over for this start only: nothing is stored, so the next one offers the download again.
  const isOfflineContentPostponed = useRef(false);
  const postponeOfflineContent = useCallback((): void => {
    isOfflineContentPostponed.current = true;
    dispatch({ type: OnboardingAction.USER_ACTION_HANDLE_OFFLINE });
  }, []);

  // 3. Online Status (Reusing existing hook)
  const isOnline = useOnlineStatus();

  // 4. Push Notification Status (Reusing existing hook)
  const { isSubscribed: hasPushSubscription, isChecked: isPushChecked } = usePushNotificationState({
    locale,
  });

  // 5. Native Push Subscription Status (lightweight, no tRPC dependency)
  const hasNativePushSubscription = useNativePushSubscriptionStatus();

  // 6. The numbers the onboarding offers for the address book
  const trpc = useTRPC();
  const { data: emergencyContacts = NO_CONTACTS } = useQuery(
    trpc.emergency.getEmergencyContacts.queryOptions({ locale }),
  );
  const hasEmergencyNumber = emergencyContacts.length > 0;

  const { authStatus, isAsking, askAgain } = useOnboardingAuthStatus(isOnline);
  const searchParameters = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { navigateToPushTarget, leaveForPushTarget } = usePushNavigation();

  // Sync Auth Status & Cookies to FSM Context
  useEffect(() => {
    const hasAnsweredCookieBanner = getAnalyticsConsent() !== 'unanswered';
    const hasSkippedAuth = isCookieTrue(Cookie.HAS_SKIPPED_AUTH);
    // whoever has a session is no guest any more
    if (authStatus === 'authenticated') Cookies.remove(Cookie.HAS_SKIPPED_AUTH);

    dispatch({
      type: OnboardingAction.UPDATE_CONTEXT,
      payload: {
        hasAnsweredCookieBanner,
        authStatus,
        hasSkippedLogin: hasSkippedAuth,
        // Only ever set here: where the storage is full an answer is not kept, and reading it
        // back would bring the step on again right after it was answered.
        ...(readPreference('push-step-answered') && { hasAnsweredPush: true }),
        ...(readPreference('emergency-contact-step-answered') && {
          hasAnsweredEmergencyContact: true,
        }),
        ...(readPreference('own-number-step-answered') && { hasAnsweredOwnNumber: true }),
        hasEmergencyNumber,
        ...(readPreference('offline-content-handled') && { offlineContentHandled: true }),
        isOnline,
        hasCachedContent,
        hasDownloadedContent,
        // In native mode, derive hasPushSubscription from the native bridge status
        // (which reports FCM token + authorization). In web mode, use the Web Push
        // subscription check from usePushNotificationState.
        hasPushSubscription: isNativeAppWebView()
          ? hasNativePushSubscription && !readPreference('native-push-opted-out')
          : hasPushSubscription,
        isCheckingPush: !isNativeAppWebView() && !isPushChecked,
      },
    });
  }, [
    authStatus,
    isOnline,
    isPushChecked,
    hasCachedContent,
    hasDownloadedContent,
    hasPushSubscription,
    hasNativePushSubscription,
    hasEmergencyNumber,
  ]);

  useEffect(() => {
    dispatch({
      type: OnboardingAction.UPDATE_CONTEXT,
      payload: { isSessionExpired: searchParameters.get('session') === 'expired' },
    });
  }, [searchParameters]);

  // Keep track of whether we initially booted in app-mode
  const isAppModeInitial = useRef(
    searchParameters.get('app-mode') === 'true' ||
      searchParameters.get(DesignModeTriggers.QUERY_PARAM_FORCE) === 'true',
  );

  // Clear skip auth cookie if signalled by query param or if navigating manually to /entrypoint
  useEffect(() => {
    // If the user manually navigated to /entrypoint (without app-mode on initial load), they likely want to log in.
    // Clear the skipped auth cookie so they are presented with the login screen.
    if (searchParameters.get('clearSkip') === 'true' || !isAppModeInitial.current) {
      Cookies.remove(Cookie.HAS_SKIPPED_AUTH);
      dispatch({
        type: OnboardingAction.UPDATE_CONTEXT,
        payload: { hasSkippedLogin: false },
      });
    }
  }, [searchParameters]);

  // Ask the app for the push state again when it regains focus, e.g. from the device settings
  useEffect(() => {
    const handleFocus = (): void => {
      if (isNativeAppWebView()) {
        globalThis.AppWebViewNativePush?.getStatus();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return (): void => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, []);

  const answerCookiesCallback = useCallback((): void => {
    dispatch({ type: OnboardingAction.USER_ACTION_ANSWER_COOKIES });
  }, []);

  const handlePushNotification = useCallback((): void => {
    writePreference('push-step-answered', true);
    dispatch({ type: OnboardingAction.USER_ACTION_ANSWER_PUSH });
  }, []);

  const handleEmergencyContact = useCallback((): void => {
    writePreference('emergency-contact-step-answered', true);
    dispatch({ type: OnboardingAction.USER_ACTION_ANSWER_EMERGENCY_CONTACT });
  }, []);

  const handleOwnNumber = useCallback((): void => {
    writePreference('own-number-step-answered', true);
    dispatch({ type: OnboardingAction.USER_ACTION_ANSWER_OWN_NUMBER });
  }, []);

  // Design Mode Effect
  useEffect(() => {
    const forceAppMode = searchParameters.get(DesignModeTriggers.QUERY_PARAM_FORCE) === 'true';
    const isWebkitBasedBrowser = isSafariOnAppleDevice();
    const currentMode = Cookies.get(Cookie.DESIGN_MODE);

    let shouldUpdateCookie = false;
    let shouldRedirect = false;

    if (forceAppMode) {
      shouldUpdateCookie = true;
      shouldRedirect = true;
    } else if (isWebkitBasedBrowser && currentMode !== DesignCodes.APP_DESIGN) {
      shouldUpdateCookie = true;
      // No need to redirect if we're just setting the cookie based on browser detection
    }

    if (shouldUpdateCookie) {
      Cookies.set(Cookie.DESIGN_MODE, DesignCodes.APP_DESIGN, { expires: 730 });
    }

    if (shouldRedirect) {
      const params = new URLSearchParams(searchParameters.toString());
      params.delete(DesignModeTriggers.QUERY_PARAM_FORCE);
      // Construct the new URL carefully to avoid empty query strings
      const queryString = params.toString();
      const newUrl = queryString ? `${pathname}?${queryString}` : pathname;
      router.replace(newUrl);
    }
  }, [searchParameters, pathname, router]);

  const setOnboardingStep = useCallback((): void => {
    // Manual step forcing is ignored in favor of FSM context evaluation
    dispatch({ type: OnboardingAction.EVALUATE_NEXT_STEP });
  }, []);

  const handleSkipLogin = useCallback((): void => {
    skipLoginUtil();
    dispatch({ type: OnboardingAction.USER_ACTION_SKIP_LOGIN });
  }, []);

  // Listen for late native push open events arriving during onboarding on cold start
  useEffect(() => {
    const handleNativePushEvent = (event: Event): void => {
      const customEvent = event as CustomEvent<
        | {
            type?: string;
            payload?: Record<string, unknown>;
          }
        | null
        | undefined
      >;
      const detail = customEvent.detail;
      if (detail?.type === 'native-push-open') {
        const targetUrl = extractTargetUrl(detail.payload ?? {});
        if (targetUrl) {
          console.log(
            '[Onboarding] Native push open event received, executing navigation to:',
            targetUrl,
          );
          navigateToPushTarget(targetUrl);
        }
      }
    };

    globalThis.addEventListener('app-webview-native-push-event', handleNativePushEvent);
    return (): void => {
      globalThis.removeEventListener('app-webview-native-push-event', handleNativePushEvent);
    };
  }, [navigateToPushTarget]);

  // Determine target redirect path for prefetching and post-onboarding navigation
  const targetRedirectPath = useMemo((): string => {
    try {
      const pendingRedirect =
        sessionStorage.getItem('pending_push_redirect') ??
        localStorage.getItem('pending_push_redirect');
      if (pendingRedirect) return pendingRedirect;
    } catch {
      // ignore SSR / storage unavailable
    }

    // Anyone can build a link to the entrypoint, so only a path on this origin is followed.
    const redirectToParameter = resolveSameOriginPath(
      searchParameters.get('redirectTo') ??
        searchParameters.get('url') ??
        searchParameters.get('path'),
    );
    const chatIdParameter = searchParameters.get('chatId');

    if (redirectToParameter !== undefined) return redirectToParameter;
    if (chatIdParameter) return `/app/chat/${chatIdParameter}`;

    const shareText = searchParameters.get('text');
    const shareTitle = searchParameters.get('title');
    const shareUrl = searchParameters.get('url');

    if (shareText !== null || shareTitle !== null || shareUrl !== null) {
      const params = new URLSearchParams();
      if (shareText !== null) params.set('text', shareText);
      if (shareTitle !== null) params.set('title', shareTitle);
      if (shareUrl !== null) params.set('url', shareUrl);
      return `/app/chat?${params.toString()}`;
    }

    return '/app/dashboard';
  }, [searchParameters]);

  // A step on screen means the onboarding is not done: the next start has to boot it again.
  useEffect(() => {
    if (onboardingStep !== OnboardingStep.Loading && onboardingStep !== OnboardingStep.Checking) {
      forgetOnboardingComplete();
    }
  }, [onboardingStep]);

  // Redirect to target destination or dashboard when finished
  // The effect runs again whenever one of its dependencies changes. Leaving the entrypoint is
  // always a full page load, and a second one would abort the load the first one started.
  const hasLeft = useRef(false);
  useEffect(() => {
    if (onboardingStep === OnboardingStep.Loading) {
      if (hasLeft.current) return;
      hasLeft.current = true;
      // The next start skips the entrypoint, see ONBOARDING_COMPLETE_KEY. Offline the login, push
      // and download steps were passed over, not answered, so they wait for a start online. The
      // same goes for a server that did not answer and for a download that could not be offered.
      if (isOnline && authStatus !== 'unknown' && !isOfflineContentPostponed.current) {
        rememberOnboardingComplete();
      }
      let target = targetRedirectPath;
      try {
        target =
          sessionStorage.getItem('pending_push_redirect') ??
          localStorage.getItem('pending_push_redirect') ??
          targetRedirectPath;
      } catch {
        // ignore SSR / storage unavailable
      }

      // The entrypoint has a root layout of its own, so leaving it is always a full page load;
      // `router.push` only fetched an RSC payload first and threw it away, which costs a round
      // trip online and a whole network timeout on wifi without an uplink. Replacing the entry
      // also keeps the back gesture on the dashboard from returning here.
      leaveForPushTarget(target);
    }
  }, [onboardingStep, leaveForPushTarget, targetRedirectPath, isOnline, authStatus]);

  return {
    locale,
    onboardingStep,
    handleLanguageChange,
    answerCookiesCallback,
    handlePushNotification,
    emergencyContacts,
    handleEmergencyContact,
    handleOwnNumber,
    handleOfflineContent,
    postponeOfflineContent,
    setOnboardingStep,
    handleSkipLogin,
    isAskingServer: isAsking,
    askServerAgain: askAgain,
  };
};

export interface UseOnboardingReturn {
  locale: Locale;
  onboardingStep: OnboardingStep;
  handleLanguageChange: (newLocale: string) => void;
  answerCookiesCallback: () => void;
  handlePushNotification: () => void;
  /** The numbers for an emergency, empty until the server named them. */
  emergencyContacts: EmergencyContact[];
  handleEmergencyContact: () => void;
  handleOwnNumber: () => void;
  handleOfflineContent: () => void;
  /** Leaves the download step unanswered, because there was no download to offer. */
  postponeOfflineContent: () => void;
  setOnboardingStep: () => void;
  handleSkipLogin: () => void;
  /** The server is being asked for the session, see `OnboardingStep.ServerUnreachable`. */
  isAskingServer: boolean;
  askServerAgain: () => void;
}
