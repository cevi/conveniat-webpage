'use client';

import { Button } from '@/components/ui/buttons/button';
import { Circle, StageText } from '@/features/wristbands/components/scan-stage';
import { useNfcBackOn } from '@/features/wristbands/hooks/use-nfc-back-on';
import { canOpenNfcSettings, openNfcSettings } from '@/features/wristbands/native-nfc';
import { failureNotice, nfcFailureText, translate } from '@/features/wristbands/texts';
import type { Locale } from '@/types/types';
import { Loader2, Nfc } from 'lucide-react';
import type React from 'react';

/** The NFC waves crossed out; the wider line in the circle's colour cuts the waves apart. */
const NfcOff: React.FC = () => (
  <Nfc>
    <path d="m2.5 3.5 18.5 17" className="stroke-danger-soft" strokeWidth={4.6} />
    <path d="m2.5 3.5 18.5 17" />
  </Nfc>
);

/**
 * The scanner while the phone's NFC is off: says so in place of asking for a band the phone
 * cannot read, and goes on by itself once NFC is back on. An app that can open the phone's NFC
 * settings offers that; with one that cannot, the AVP goes there alone and may check again here.
 */
export const NfcOffStage: React.FC<{
  locale: Locale;
  /** starts the scanner again, once NFC is on */
  onBackOn: () => void;
  cancelButton: React.ReactNode;
  /** what the scanner also says in its other states */
  children?: React.ReactNode;
}> = ({ locale, onBackOn, cancelButton, children }) => {
  const { checking, check } = useNfcBackOn(onBackOn);
  const opensSettings = canOpenNfcSettings();

  return (
    <>
      <Circle tone="off">
        <NfcOff />
      </Circle>
      <div role="alert">
        <StageText
          tone="off"
          title={failureNotice(nfcFailureText('disabled'), locale).title}
          hint={translate(opensSettings ? 'nfcOffTurnOn' : 'nfcOffInSettings', locale)}
        />
      </div>
      {children}
      <div className="mt-6 grid grid-cols-[2fr_3fr] gap-2.5">
        {cancelButton}
        {opensSettings ? (
          <Button variant="primary" size="touch" onClick={openNfcSettings}>
            {translate('turnOnNfc', locale)}
          </Button>
        ) : (
          <Button variant="primary" size="touch" disabled={checking} onClick={check}>
            {checking && <Loader2 className="animate-spin" aria-hidden />}
            {translate('checkAgain', locale)}
          </Button>
        )}
      </div>
    </>
  );
};
