'use client';
import { Button } from '@/components/ui/buttons/button';
import { textInputClassName } from '@/components/ui/field';
import { useOwnEmergencyPhoneNumber } from '@/hooks/use-own-emergency-phone-number';
import type { Locale, StaticTranslationString } from '@/types/types';
import {
  formatInternationalPhoneNumber,
  toInternationalPhoneNumber,
} from '@/utils/international-phone-number';
import { cn } from '@/utils/tailwindcss-override';
import { CircleAlert, Lock } from 'lucide-react';
import type React from 'react';
import { useId, useState } from 'react';

export const ownEmergencyNumberTitle: StaticTranslationString = {
  de: 'Deine Handynummer',
  en: 'Your mobile number',
  fr: 'Ton numéro de portable',
};

export const whyOwnEmergencyNumberText: StaticTranslationString = {
  de: 'Wenn du Alarm auslöst, kann dich die Einsatzzentrale so zurückrufen.',
  en: 'If you raise an alarm, the operations centre can call you back.',
  fr: 'Si tu déclenches une alerte, la centrale d’intervention peut te rappeler.',
};

const whoSeesItText: StaticTranslationString = {
  de: 'Nur die Einsatzzentrale sieht die Nummer, und nur bei einem Alarm von dir.',
  en: 'Only the operations centre sees the number, and only when you raise an alarm.',
  fr: 'Seule la centrale d’intervention voit le numéro, et seulement si tu déclenches une alerte.',
};

const saveText: StaticTranslationString = {
  de: 'Nummer speichern',
  en: 'Save number',
  fr: 'Enregistrer le numéro',
};

const deleteText: StaticTranslationString = {
  de: 'Nummer löschen',
  en: 'Delete number',
  fr: 'Supprimer le numéro',
};

const incompleteText: StaticTranslationString = {
  de: 'Diese Nummer ist nicht vollständig. Beispiel: 079 123 45 67',
  en: 'This number is not complete. Example: 079 123 45 67',
  fr: 'Ce numéro n’est pas complet. Exemple : 079 123 45 67',
};

const failedText: StaticTranslationString = {
  de: 'Das hat nicht geklappt. Prüfe dein Netz und versuche es nochmals.',
  en: 'That did not work. Check your connection and try again.',
  fr: 'Cela n’a pas marché. Vérifie ta connexion et réessaie.',
};

/**
 * The form for the number a person leaves for emergencies. It starts with the number stored so far
 * and says who sees it.
 *
 * @param onDone after the number was saved or deleted
 */
export const OwnEmergencyNumberForm: React.FC<{
  locale: Locale;
  onDone: () => void;
  /** lets the user delete a stored number; the onboarding only asks for one */
  canDelete?: boolean;
}> = ({ locale, onDone, canDelete = false }) => {
  const { phoneNumber, save, remove, isSaving, isRemoving, hasFailed } =
    useOwnEmergencyPhoneNumber();
  // undefined until the user types, so a stored number that arrives late still fills the field
  const [typed, setTyped] = useState<string>();
  const [isIncomplete, setIsIncomplete] = useState(false);
  const errorId = useId();

  const hasStored = typeof phoneNumber === 'string';
  const value = typed ?? (hasStored ? formatInternationalPhoneNumber(phoneNumber) : '');
  const failure = hasFailed ? failedText : undefined;
  const error = isIncomplete ? incompleteText : failure;
  const isBusy = isSaving || isRemoving;

  const submit = async (event: React.SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const complete = toInternationalPhoneNumber(value);
    setIsIncomplete(complete === undefined);
    if (complete === undefined) return;
    try {
      await save(complete);
      onDone();
    } catch {
      // `hasFailed` says so
    }
  };

  const deleteNumber = async (): Promise<void> => {
    try {
      await remove();
      onDone();
    } catch {
      // `hasFailed` says so
    }
  };

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        // never in a session recording or an analytics event
        className={cn(textInputClassName, 'ph-no-capture')}
        aria-label={ownEmergencyNumberTitle[locale]}
        aria-invalid={isIncomplete}
        aria-describedby={error === undefined ? undefined : errorId}
        placeholder="079 123 45 67"
        maxLength={40}
        value={value}
        onChange={(event) => {
          setTyped(event.target.value);
          setIsIncomplete(false);
        }}
      />

      {error === undefined ? (
        <p className="bg-quiet flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal text-green-700">
          <Lock className="text-conveniat-green mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{whoSeesItText[locale]}</span>
        </p>
      ) : (
        <p
          id={errorId}
          role="alert"
          className="bg-danger-soft text-danger-text flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal"
        >
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error[locale]}</span>
        </p>
      )}

      <Button
        type="submit"
        variant="primary"
        size="touch"
        className="w-full"
        disabled={isBusy || value.trim() === ''}
      >
        {saveText[locale]}
      </Button>
      {canDelete && hasStored && (
        <Button
          type="button"
          variant="danger"
          size="touch"
          className="w-full"
          disabled={isBusy}
          onClick={() => void deleteNumber()}
        >
          {deleteText[locale]}
        </Button>
      )}
    </form>
  );
};
