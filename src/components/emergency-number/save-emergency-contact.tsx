'use client';
import { Button } from '@/components/ui/buttons/button';
import { Card } from '@/components/ui/card';
import type { Locale, StaticTranslationString } from '@/types/types';
import { assignLocation } from '@/utils/assign-location';
import { isIosDevice } from '@/utils/browser-detection';
import type { EmergencyContact } from '@/utils/emergency-contact';
import { emergencyContactName, emergencyContactPath } from '@/utils/emergency-contact';
import { isNativeAppWebView } from '@/utils/standalone-check';
import { Check, CircleAlert, Copy, UserRoundPlus } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const saveText: StaticTranslationString = {
  de: 'In Kontakten speichern',
  en: 'Save to contacts',
  fr: 'Enregistrer dans les contacts',
};

const copyText: StaticTranslationString = {
  de: 'Kopieren',
  en: 'Copy',
  fr: 'Copier',
};

const openFileText: StaticTranslationString = {
  de: 'Öffne jetzt «{name}» und bestätige das Speichern.',
  en: 'Now open “{name}” and confirm saving.',
  fr: 'Ouvre maintenant «\u00A0{name}\u00A0» et confirme l’enregistrement.',
};

const openDownloadText: StaticTranslationString = {
  de: 'Wische vom oberen Rand nach unten und tippe auf «{name}».',
  en: 'Swipe down from the top of the screen and tap “{name}”.',
  fr: 'Balaie depuis le haut de l’écran et touche «\u00A0{name}\u00A0».',
};

const saveShownText: StaticTranslationString = {
  de: 'Bestätige jetzt das Speichern auf deinem Gerät.',
  en: 'Now confirm saving on your device.',
  fr: 'Confirme maintenant l’enregistrement sur ton appareil.',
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
 * Whether the phone takes contacts over from a file. The iPhone app does so only in the builds
 * that say it, in the others each number is copied.
 */
const canOpenContactFile = (): boolean =>
  !(isNativeAppWebView() && isIosDevice()) || globalThis.AppWebViewNativeApp?.contactFiles === true;

type SaveResult = 'opened' | 'downloaded' | 'shown' | 'copied' | 'copy-failed';

const resultText: Record<SaveResult, StaticTranslationString> = {
  opened: openFileText,
  downloaded: openDownloadText,
  shown: saveShownText,
  copied: copiedText,
  'copy-failed': copyFailedText,
};

/** What becomes of a contact file: iOS shows the contacts, the Android app downloads it unseen. */
const openContactFile = (locale: Locale): SaveResult => {
  assignLocation(emergencyContactPath(locale));
  if (isIosDevice()) return 'shown';
  return isNativeAppWebView() ? 'downloaded' : 'opened';
};

/** What the hint under the numbers says, and which name it is about. */
interface SaveHint {
  result: SaveResult;
  name: string;
}

interface SaveEmergencyContactProperties {
  locale: Locale;
  contacts: EmergencyContact[];
  /** The page cannot see whether the phone kept the contacts, only that they were handed over. */
  onHandedOver?: () => void;
  /** the look of the button once the contacts were handed over */
  variantAfterwards?: 'primary' | 'outlined';
}

/** Puts the emergency numbers into the address book of the phone, as far as the phone lets a page. */
export const SaveEmergencyContact: React.FC<SaveEmergencyContactProperties> = ({
  locale,
  contacts,
  onHandedOver,
  variantAfterwards = 'primary',
}) => {
  const [hint, setHint] = useState<SaveHint>();
  const opensFile = canOpenContactFile();

  const saveAll = (): void => {
    setHint({ result: openContactFile(locale), name: emergencyContactName[locale] });
    onHandedOver?.();
  };

  const copy = async ({ name, phoneNumber }: EmergencyContact): Promise<void> => {
    try {
      await navigator.clipboard.writeText(phoneNumber);
      setHint({ result: 'copied', name });
    } catch {
      setHint({ result: 'copy-failed', name });
    }
    onHandedOver?.();
  };

  const HintIcon = hint?.result === 'copy-failed' ? CircleAlert : Check;

  return (
    <div className="flex flex-col gap-3">
      <Card as="ul" divided>
        {contacts.map((contact) => (
          <li
            key={contact.name}
            className="flex items-center gap-3 px-3 py-2.5 text-left text-[15px] leading-5"
          >
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-green-900">{contact.name}</div>
              <div className="mt-px text-green-700 tabular-nums">{contact.phoneNumber}</div>
            </div>
            {!opensFile && (
              <Button
                variant="outlined"
                size="touchIcon"
                aria-label={`${copyText[locale]}: ${contact.name}`}
                onClick={() => void copy(contact)}
              >
                <Copy className="h-5 w-5" aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </Card>
      {hint !== undefined && (
        <p
          role="status"
          className="bg-quiet flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal text-green-700"
        >
          <HintIcon className="text-conveniat-green mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          {/* the name stays on one line, so that it is easy to find again on the phone */}
          <span>
            {resultText[hint.result][locale].replace('{name}', hint.name.replaceAll(' ', '\u00A0'))}
          </span>
        </p>
      )}
      {opensFile && (
        <Button
          variant={hint === undefined ? 'primary' : variantAfterwards}
          size="touch"
          className="w-full"
          onClick={saveAll}
        >
          <UserRoundPlus className="h-5 w-5" aria-hidden="true" />
          {saveText[locale]}
        </Button>
      )}
    </div>
  );
};
