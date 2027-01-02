'use client';

import { Button } from '@/components/ui/buttons/button';
import { AcceptCookieEntrypointComponent } from '@/features/onboarding/components/accept-cookies-component';
import {
  continueWithoutContactText,
  EmergencyContactStep,
} from '@/features/onboarding/components/emergency-contact-step';
import { FancyLoadingScreen } from '@/features/onboarding/components/fancy-loading-screen';
import { LanguageSwitcher } from '@/features/onboarding/components/language-switcher';
import { loginDismissText, LoginScreen } from '@/features/onboarding/components/login-screen';
import {
  NoInternetComponent,
  ServerUnreachableComponent,
} from '@/features/onboarding/components/no-internet-component';
import { OfflineContentEntrypointComponent } from '@/features/onboarding/components/offline-content-component';
import { OnboardingLayout } from '@/features/onboarding/components/onboarding-layout';
import { OnboardingProgress } from '@/features/onboarding/components/onboarding-progress';
import {
  continueWithoutNumberText,
  OwnNumberStep,
} from '@/features/onboarding/components/own-number-step';
import { PushNotificationSubscriptionManager } from '@/features/onboarding/components/push-notification-subscription-manager';
import { continueWithoutPushText } from '@/features/onboarding/components/push-step-texts';
import { useOnboarding } from '@/features/onboarding/hooks/use-onboarding';
import { OnboardingStep } from '@/features/onboarding/types';

import { writePreference } from '@/lib/preferences';
import { motion } from 'framer-motion';
import type React from 'react';
import { useState } from 'react';

export const OnboardingProcessContent: React.FC = () => {
  const {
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
    isAskingServer,
    askServerAgain,
  } = useOnboarding();
  const [isContactHandedOver, setIsContactHandedOver] = useState(false);

  // Define footer content based on step
  let footer: React.ReactNode = <div className="invisible h-11">Spacer</div>; // Default spacer

  if (onboardingStep === OnboardingStep.Login) {
    footer = (
      <Button variant="plain" size="touch" className="text-green-500" onClick={handleSkipLogin}>
        {loginDismissText[locale]}
      </Button>
    );
  } else if (onboardingStep === OnboardingStep.PushNotifications) {
    footer = (
      <Button
        variant="plain"
        size="touch"
        className="text-green-500"
        onClick={() => {
          // Outlives a logout, or the start-up restore would subscribe a browser that still
          // holds the permission of an earlier user. Turning push on in the settings clears it.
          writePreference('web-push-opted-out', true);
          handlePushNotification();
        }}
      >
        {continueWithoutPushText[locale]}
      </Button>
    );
  } else if (onboardingStep === OnboardingStep.EmergencyContact && !isContactHandedOver) {
    footer = (
      <Button
        variant="plain"
        size="touch"
        className="text-green-500"
        onClick={handleEmergencyContact}
      >
        {continueWithoutContactText[locale]}
      </Button>
    );
  } else if (onboardingStep === OnboardingStep.OwnNumber) {
    footer = (
      <Button variant="plain" size="touch" className="text-green-500" onClick={handleOwnNumber}>
        {continueWithoutNumberText[locale]}
      </Button>
    );
  }

  // Loading & Checking fall through to the default and keep the loading screen.
  let screen: React.ReactNode = <FancyLoadingScreen locale={locale} />;

  switch (onboardingStep) {
    case OnboardingStep.Initial: {
      screen = <AcceptCookieEntrypointComponent locale={locale} callback={answerCookiesCallback} />;
      break;
    }
    case OnboardingStep.Login: {
      screen = <LoginScreen locale={locale} />;
      break;
    }
    case OnboardingStep.PushNotifications: {
      screen = (
        <PushNotificationSubscriptionManager
          callback={handlePushNotification}
          locale={locale}
          registrationSource="/entrypoint"
        />
      );
      break;
    }
    case OnboardingStep.EmergencyContact: {
      screen = (
        <EmergencyContactStep
          locale={locale}
          contacts={emergencyContacts}
          isHandedOver={isContactHandedOver}
          onHandedOver={() => setIsContactHandedOver(true)}
          onContinue={handleEmergencyContact}
        />
      );
      break;
    }
    case OnboardingStep.OwnNumber: {
      screen = <OwnNumberStep locale={locale} onContinue={handleOwnNumber} />;
      break;
    }
    case OnboardingStep.OfflineContent: {
      screen = (
        <OfflineContentEntrypointComponent
          callback={handleOfflineContent}
          onPostpone={postponeOfflineContent}
          locale={locale}
        />
      );
      break;
    }
    case OnboardingStep.NoInternet: {
      screen = <NoInternetComponent locale={locale} />;
      break;
    }
    case OnboardingStep.ServerUnreachable: {
      screen = (
        <ServerUnreachableComponent
          locale={locale}
          isAsking={isAskingServer}
          onAskAgain={askServerAgain}
        />
      );
      break;
    }
    default: {
      break;
    }
  }

  return (
    <div className="relative mx-auto flex min-h-svh max-w-96 flex-col items-center justify-center p-4">
      <LanguageSwitcher onLanguageChange={handleLanguageChange} currentLocale={locale} />

      <div className="flex w-full flex-grow items-center justify-center">
        <OnboardingLayout footer={footer}>
          {/*
            The onboarding screens are deliberately NOT wrapped in `AnimatePresence`, and their
            enter animation deliberately never starts from `opacity: 0`.

            `AnimatePresence mode="wait"` keeps the incoming child unmounted until the outgoing
            child's exit animation reports completion. Every cold start swaps the key immediately
            (the FSM starts at `Checking` and the first effect flush moves it to `Initial`), so
            that handover runs on the very first frames after hydration - exactly when iOS is most
            likely to have the WKWebView hidden or throttled. WebKit suspends animation timelines
            in that state and does not reliably fire their completion event on resume, so the
            handover never finishes and the card stays permanently empty: no cookie banner, no
            button, nothing for the user to press. Rendering the current step directly means a
            stalled animation can no longer gate what is on screen.

            For the same reason `initial` only offsets the screen instead of hiding it. If the
            animation driver never ticks, the content sits 20px off - visible and interactive -
            rather than stuck at zero opacity.
          */}
          <motion.div
            key={onboardingStep}
            initial={{ x: 20 }}
            animate={{ x: 0 }}
            transition={{ duration: 0.3 }}
            className="w-full"
          >
            {screen}
          </motion.div>
        </OnboardingLayout>
      </div>

      <OnboardingProgress
        locale={locale}
        currentStep={onboardingStep}
        onStepClick={setOnboardingStep}
      />
    </div>
  );
};

export const OnboardingProcess: React.FC = () => {
  return <OnboardingProcessContent />;
};
