import {
  OwnEmergencyNumberForm,
  ownEmergencyNumberTitle,
  whyOwnEmergencyNumberText,
} from '@/components/emergency-number/own-emergency-number-form';
import type { Locale, StaticTranslationString } from '@/types/types';
import type React from 'react';

export const continueWithoutNumberText: StaticTranslationString = {
  de: 'Ohne Nummer weiter',
  en: 'Continue without a number',
  fr: 'Continuer sans numéro',
};

/** Asks for the number the Einsatzzentrale calls back on. */
export const OwnNumberStep: React.FC<{ locale: Locale; onContinue: () => void }> = ({
  locale,
  onContinue,
}) => (
  <div className="flex flex-col">
    <h2 className="font-heading text-heading text-[17px] leading-snug font-bold">
      {ownEmergencyNumberTitle[locale]}
    </h2>
    <p className="mt-2 mb-4 text-[15px] leading-normal text-balance text-green-700">
      {whyOwnEmergencyNumberText[locale]}
    </p>
    <OwnEmergencyNumberForm locale={locale} onDone={onContinue} />
  </div>
);
