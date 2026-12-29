'use client';
import { Button } from '@/components/ui/buttons/button';
import type { Locale, StaticTranslationString } from '@/types/types';
import { assignLocation } from '@/utils/assign-location';
import { isIosDevice } from '@/utils/browser-detection';
import { emergencyContactName, emergencyContactPath } from '@/utils/emergency-contact';
import { isNativeAppWebView } from '@/utils/standalone-check';
import { Check, CircleAlert, Copy, UserRoundPlus } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const saveText: StaticTranslationString = {
  de: 'Kontakt speichern',
  en: 'Save contact',
  fr: 'Enregistrer le contact',
};

const copyText: StaticTranslationString = {
  de: 'Nummer kopieren',
  en: 'Copy number',
  fr: 'Copier le numéro',
};

const openFileText: StaticTranslationString = {
  de: 'Öffne jetzt «{name}» und speichere den Kontakt.',
  en: 'Now open “{name}” and save the contact.',
  fr: 'Ouvre maintenant «\u00A0{name}\u00A0» et enregistre le contact.',
};

const openDownloadText: StaticTranslationString = {
  de: 'Wische vom oberen Rand nach unten und tippe auf «{name}».',
  en: 'Swipe down from the top of the screen and tap “{name}”.',
  fr: 'Balaie depuis le haut de l’écran et touche «\u00A0{name}\u00A0».',
};

const saveShownText: StaticTranslationString = {
  de: 'Speichere jetzt den Kontakt, den dein Gerät zeigt.',
  en: 'Now save the contact your device shows.',
  fr: 'Enregistre maintenant le contact que ton appareil affiche.',
};

const copiedText: StaticTranslationString = {
  de: 'Kopiert. Füge die Nummer in deinen Kontakten als «{name}» ein.',
  en: 'Copied. Add the number to your contacts as “{name}”.',
  fr: 'Copié. Ajoute le numéro à tes contacts sous «\u00A0{name}\u00A0».',
};

const copyFailedText: StaticTranslationString = {
  de: 'Kopieren ging nicht. Tippe die Nummer in deinen Kontakten ein.',
  en: 'Copying did not work. Type the number into your contacts.',
  fr: 'La copie n’a pas marché. Saisis le numéro dans tes contacts.',
};

/**
 * Whether the phone takes a contact over from a file. The iPhone app opens neither a contact file
 * nor another app that could, so there the number is copied.
 */
const canOpenContactFile = (): boolean => !(isNativeAppWebView() && isIosDevice());

type SaveResult = 'opened' | 'downloaded' | 'shown' | 'copied' | 'copy-failed';

const resultText: Record<SaveResult, StaticTranslationString> = {
  opened: openFileText,
  downloaded: openDownloadText,
  shown: saveShownText,
  copied: copiedText,
  'copy-failed': copyFailedText,
};

/** What becomes of a contact file: iOS shows the contact, the Android app downloads it unseen. */
const openContactFile = (locale: Locale): SaveResult => {
  assignLocation(emergencyContactPath(locale));
  if (isIosDevice()) return 'shown';
  return isNativeAppWebView() ? 'downloaded' : 'opened';
};

interface SaveEmergencyContactProperties {
  locale: Locale;
  phoneNumber: string;
  /** The page cannot see whether the phone kept the contact, only that it was handed over. */
  onHandedOver?: () => void;
  /** the look of the button once the number was handed over */
  variantAfterwards?: 'primary' | 'outlined';
}

/** Puts the emergency number into the address book of the phone, as far as the phone lets a page. */
export const SaveEmergencyContact: React.FC<SaveEmergencyContactProperties> = ({
  locale,
  phoneNumber,
  onHandedOver,
  variantAfterwards = 'primary',
}) => {
  const [result, setResult] = useState<SaveResult>();
  const opensFile = canOpenContactFile();

  const handOver = async (): Promise<void> => {
    if (opensFile) {
      setResult(openContactFile(locale));
    } else {
      try {
        await navigator.clipboard.writeText(phoneNumber);
        setResult('copied');
      } catch {
        setResult('copy-failed');
      }
    }
    onHandedOver?.();
  };

  const ButtonIcon = opensFile ? UserRoundPlus : Copy;
  // the name stays on one line, so that it is easy to find again on the phone
  const contactName = emergencyContactName[locale].replaceAll(' ', '\u00A0');
  const ResultIcon = result === 'copy-failed' ? CircleAlert : Check;

  return (
    <div className="flex flex-col gap-3">
      {result !== undefined && (
        <p
          role="status"
          className="bg-quiet flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal text-green-700"
        >
          <ResultIcon className="text-conveniat-green mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{resultText[result][locale].replace('{name}', contactName)}</span>
        </p>
      )}
      <Button
        variant={result === undefined ? 'primary' : variantAfterwards}
        size="touch"
        className="w-full"
        onClick={() => void handOver()}
      >
        <ButtonIcon className="h-5 w-5" aria-hidden="true" />
        {(opensFile ? saveText : copyText)[locale]}
      </Button>
    </div>
  );
};
