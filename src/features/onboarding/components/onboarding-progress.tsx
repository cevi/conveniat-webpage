'use client';

import { offlineContentTitle } from '@/features/onboarding/onboarding-constants';
import { OnboardingStep } from '@/features/onboarding/types';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { motion } from 'framer-motion';
import type React from 'react';

const steps: { step: OnboardingStep; name: StaticTranslationString }[] = [
  { step: OnboardingStep.Initial, name: { de: 'Cookies', en: 'Cookies', fr: 'Cookies' } },
  { step: OnboardingStep.Login, name: { de: 'Anmeldung', en: 'Login', fr: 'Connexion' } },
  { step: OnboardingStep.PushNotifications, name: { de: 'Push', en: 'Push', fr: 'Push' } },
  {
    step: OnboardingStep.EmergencyContact,
    name: { de: 'Notfallnummern', en: 'Emergency numbers', fr: 'Numéros d’urgence' },
  },
  {
    step: OnboardingStep.OwnNumber,
    name: { de: 'Deine Handynummer', en: 'Your mobile number', fr: 'Ton numéro de portable' },
  },
  { step: OnboardingStep.OfflineContent, name: offlineContentTitle },
];

const stepText: StaticTranslationString = { de: 'Schritt', en: 'Step', fr: 'Étape' };
const ofText: StaticTranslationString = { de: 'von', en: 'of', fr: 'sur' };

const positionText = (index: number, locale: Locale): string =>
  `${stepText[locale]} ${index + 1} ${ofText[locale]} ${steps.length}`;

interface OnboardingProgressProperties {
  locale: Locale;
  currentStep: OnboardingStep;
  onStepClick: (step: OnboardingStep) => void;
}

export const OnboardingProgress: React.FC<OnboardingProgressProperties> = ({
  locale,
  currentStep,
  onStepClick,
}) => {
  // While checking, the first dot is drawn as the active one to prevent a layout jump, but no step
  // is open yet.
  const openIndex = steps.findIndex(({ step }) => step === currentStep);
  const stepIndex = currentStep === OnboardingStep.Checking ? 0 : openIndex;

  return (
    <div className="flex w-full flex-col items-center pt-6 pb-1">
      <div className="flex justify-center">
        {steps.map(({ step, name }, index) => {
          const isActive = index === stepIndex;
          const isCompleted = index < stepIndex;

          return (
            <button
              key={step}
              onClick={() => onStepClick(step)}
              type="button"
              disabled={!isCompleted && !isActive}
              aria-label={`${positionText(index, locale)}, ${name[locale]}`}
              aria-current={index === openIndex ? 'step' : undefined}
              className={cn(
                'group flex h-11 min-w-11 items-center justify-center px-4 focus:outline-hidden',
                !isCompleted && !isActive ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
              )}
            >
              <motion.div
                initial={false}
                animate={{
                  width: isActive ? 24 : 12,
                  height: 12,
                  backgroundColor: isActive || isCompleted ? '#47564C' : '#C2CDC5', // conveniat-green : green-200
                }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                className={cn(
                  'group-focus-visible:ring-conveniat-green rounded-full group-focus-visible:ring-2',
                )}
              />
            </button>
          );
        })}
      </div>
      {/* Keeps its height without a step, so the dots stay in place. */}
      <p className="h-5 text-sm leading-5 text-green-700">
        {openIndex !== -1 && positionText(openIndex, locale)}
      </p>
    </div>
  );
};
