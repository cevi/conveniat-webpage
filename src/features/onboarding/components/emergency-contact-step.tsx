import { SaveEmergencyContact } from '@/components/emergency-number/save-emergency-contact';
import { Button } from '@/components/ui/buttons/button';
import type { Locale, StaticTranslationString } from '@/types/types';
import type { EmergencyContact } from '@/utils/emergency-contact';
import type React from 'react';

const titleText: StaticTranslationString = {
  de: 'Notfallnummern speichern',
  en: 'Save the emergency numbers',
  fr: 'Enregistrer les numéros d’urgence',
};

const whyText: StaticTranslationString = {
  de: 'In deinen Kontakten findest du Hilfe auch ohne die App, und beim Anruf steht der Name statt einer fremden Nummer.',
  en: 'In your contacts you find help even without the app, and a call shows the name instead of an unknown number.',
  fr: 'Dans tes contacts, tu trouves de l’aide même sans l’app, et un appel affiche le nom au lieu d’un numéro inconnu.',
};

const nextText: StaticTranslationString = { de: 'Weiter', en: 'Continue', fr: 'Continuer' };

export const continueWithoutContactText: StaticTranslationString = {
  de: 'Ohne Speichern weiter',
  en: 'Continue without saving',
  fr: 'Continuer sans enregistrer',
};

/** Offers the numbers for an emergency for the address book of the phone. */
export const EmergencyContactStep: React.FC<{
  locale: Locale;
  contacts: EmergencyContact[];
  /** whether the phone got the contacts, which makes going on the next thing to do */
  isHandedOver: boolean;
  onHandedOver: () => void;
  onContinue: () => void;
}> = ({ locale, contacts, isHandedOver, onHandedOver, onContinue }) => (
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
    <div className="mt-4">
      <SaveEmergencyContact
        locale={locale}
        contacts={contacts}
        variantAfterwards="outlined"
        onHandedOver={onHandedOver}
      />
    </div>
    {isHandedOver && (
      <Button variant="primary" size="touch" className="mt-3 w-full" onClick={onContinue}>
        {nextText[locale]}
      </Button>
    )}
  </div>
);
