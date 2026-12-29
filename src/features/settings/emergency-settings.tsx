'use client';
import {
  OwnEmergencyNumberForm,
  ownEmergencyNumberTitle,
  whyOwnEmergencyNumberText,
} from '@/components/emergency-number/own-emergency-number-form';
import { SaveEmergencyContact } from '@/components/emergency-number/save-emergency-contact';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { SectionLabel } from '@/components/ui/section-label';
import { SettingsCard, SettingsRow } from '@/features/settings/components/settings-row';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useOwnEmergencyPhoneNumber } from '@/hooks/use-own-emergency-phone-number';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { formatInternationalPhoneNumber } from '@/utils/international-phone-number';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const sectionTitle: StaticTranslationString = {
  de: 'Für den Notfall',
  en: 'For an emergency',
  fr: 'En cas d’urgence',
};

const noNumberText: StaticTranslationString = {
  de: 'Nicht hinterlegt',
  en: 'Not set',
  fr: 'Non renseigné',
};

const saveContactTitle: StaticTranslationString = {
  de: 'Notfallnummer in deinen Kontakten',
  en: 'Emergency number in your contacts',
  fr: 'Numéro d’urgence dans tes contacts',
};

const saveContactExplanation: StaticTranslationString = {
  de: 'Speichere die Nummer der Einsatzzentrale auf diesem Handy, damit du sie auch ohne die App findest.',
  en: 'Save the number of the operations centre on this phone, so you find it even without the app.',
  fr: 'Enregistre le numéro de la centrale d’intervention sur ce téléphone, pour le trouver même sans l’app.',
};

/** A row that opens a sheet with what there is to set. */
const SheetRow: React.FC<{
  title: string;
  subtitle: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
}> = ({ title, subtitle, children }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className="hover:bg-quiet focus-visible:focus-row block w-full cursor-pointer text-left transition-colors"
      >
        <SettingsRow
          title={title}
          subtitle={subtitle}
          action={<ChevronRight className="h-5 w-5 text-green-500" aria-hidden="true" />}
        />
      </button>
      <BottomSheet open={isOpen} onOpenChange={setIsOpen} title={title}>
        {children(() => setIsOpen(false))}
      </BottomSheet>
    </>
  );
};

/** The number the user left for the Einsatzzentrale: change it, delete it or leave one. */
const OwnNumberRow: React.FC<{ locale: Locale }> = ({ locale }) => {
  const { phoneNumber } = useOwnEmergencyPhoneNumber();
  return (
    <SheetRow
      title={ownEmergencyNumberTitle[locale]}
      subtitle={
        phoneNumber === undefined ? undefined : (
          <span className="ph-no-capture tabular-nums">
            {phoneNumber === null
              ? noNumberText[locale]
              : formatInternationalPhoneNumber(phoneNumber)}
          </span>
        )
      }
    >
      {(close) => (
        <div className="space-y-4">
          <p className="text-[15px] leading-normal text-green-700">
            {whyOwnEmergencyNumberText[locale]}
          </p>
          <OwnEmergencyNumberForm locale={locale} onDone={close} canDelete />
        </div>
      )}
    </SheetRow>
  );
};

/** The two numbers of an emergency: the user's own, and the one of the Einsatzzentrale. */
export const EmergencySettings: React.FC<{ locale: Locale }> = ({ locale }) => {
  const trpc = useTRPC();
  const isAuthenticated = useAuthStatus() === 'authenticated';
  const { data: alertSettings } = useQuery(trpc.emergency.getAlertSettings.queryOptions());
  const emergencyPhoneNumber = alertSettings?.emergencyPhoneNumber ?? '';

  if (!isAuthenticated && emergencyPhoneNumber === '') return <></>;

  return (
    <section>
      <SectionLabel className="mb-2 px-1">{sectionTitle[locale]}</SectionLabel>
      <SettingsCard>
        {isAuthenticated && <OwnNumberRow locale={locale} />}
        {emergencyPhoneNumber !== '' && (
          <SheetRow title={saveContactTitle[locale]} subtitle={emergencyPhoneNumber}>
            {() => (
              <div className="space-y-4">
                <p className="text-[15px] leading-normal text-green-700">
                  {saveContactExplanation[locale]}
                </p>
                <SaveEmergencyContact locale={locale} phoneNumber={emergencyPhoneNumber} />
              </div>
            )}
          </SheetRow>
        )}
      </SettingsCard>
    </section>
  );
};
