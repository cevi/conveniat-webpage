import { SaveEmergencyContact } from '@/components/emergency-number/save-emergency-contact';
import { Button } from '@/components/ui/buttons/button';
import type { Locale, StaticTranslationString } from '@/types/types';
import { emergencyContactName } from '@/utils/emergency-contact';
import type React from 'react';

const titleText: StaticTranslationString = {
  de: 'Notfallnummer speichern',
  en: 'Save the emergency number',
  fr: 'Enregistrer le numéro d’urgence',
};

const whyText: StaticTranslationString = {
  de: 'Mit der Nummer in deinen Kontakten erreichst du die Einsatzzentrale auch ohne die App, und beim Anruf steht der Name statt einer fremden Nummer.',
  en: 'With the number in your contacts you reach the operations centre even without the app, and a call shows the name instead of an unknown number.',
  fr: 'Avec le numéro dans tes contacts, tu joins la centrale d’intervention même sans l’app, et un appel affiche le nom au lieu d’un numéro inconnu.',
};

const nextText: StaticTranslationString = { de: 'Weiter', en: 'Continue', fr: 'Continuer' };

export const continueWithoutContactText: StaticTranslationString = {
  de: 'Ohne Speichern weiter',
  en: 'Continue without saving',
  fr: 'Continuer sans enregistrer',
};

/** Offers the number of the Einsatzzentrale for the address book of the phone. */
export const EmergencyContactStep: React.FC<{
  locale: Locale;
  phoneNumber: string;
  /** whether the phone got the contact, which makes going on the next thing to do */
  isHandedOver: boolean;
  onHandedOver: () => void;
  onContinue: () => void;
}> = ({ locale, phoneNumber, isHandedOver, onHandedOver, onContinue }) => (
  <div className="flex flex-col">
    <h2 className="font-heading text-heading text-[17px] leading-snug font-bold">
      {titleText[locale]}
    </h2>
    {/* what to do next takes its place, so that the way on stays in sight on a small phone */}
    {!isHandedOver && (
      <p className="mt-2 text-[15px] leading-normal text-balance text-green-700">
        {whyText[locale]}
      </p>
    )}
    <div className="border-line my-4 rounded-xl border px-3 py-2.5">
      <div className="text-[15px] leading-5 font-semibold text-green-900">
        {emergencyContactName[locale]}
      </div>
      <div className="mt-px text-[15px] leading-5 text-green-700 tabular-nums">{phoneNumber}</div>
    </div>
    <SaveEmergencyContact
      locale={locale}
      phoneNumber={phoneNumber}
      variantAfterwards="outlined"
      onHandedOver={onHandedOver}
    />
    {isHandedOver && (
      <Button variant="primary" size="touch" className="mt-3 w-full" onClick={onContinue}>
        {nextText[locale]}
      </Button>
    )}
  </div>
);
