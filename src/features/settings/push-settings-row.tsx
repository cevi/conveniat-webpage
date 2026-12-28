'use client';
import { SettingsRow } from '@/features/settings/components/settings-row';
import { usePushOnDevice } from '@/features/settings/hooks/use-push-on-device';
import { usePushSwitches } from '@/features/settings/hooks/use-push-switch';
import { pushOnDeviceText, pushSettingsTitle } from '@/features/settings/push-device-texts';
import { switchTexts } from '@/features/settings/push-switch-settings';
import type { PushSwitch } from '@/lib/push-switches';
import { PUSH_SWITCHES } from '@/lib/push-switches';
import type { Locale, StaticTranslationString } from '@/types/types';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

const onForAllText: StaticTranslationString = {
  de: 'An für alles',
  en: 'On for everything',
  fr: 'Activé pour tout',
};

const onExceptText: StaticTranslationString = {
  de: 'An, ausser für {kinds}',
  en: 'On, except for {kinds}',
  fr: 'Activé, sauf pour {kinds}',
};

const onForEmergencyText: StaticTranslationString = {
  de: 'Nur für Notfall und Warnungen an',
  en: 'On for emergencies and warnings only',
  fr: 'Activé seulement pour les urgences et avertissements',
};

const chosenText = (switches: Record<PushSwitch, boolean>, locale: Locale): string => {
  const off = PUSH_SWITCHES.filter((name) => !switches[name]);
  if (off.length === 0) return onForAllText[locale];
  if (off.length === PUSH_SWITCHES.length) return onForEmergencyText[locale];
  const kinds = new Intl.ListFormat(locale).format(
    off.map((name) => switchTexts[name].title[locale]),
  );
  return onExceptText[locale].replace('{kinds}', kinds);
};

/** The way from Einstellungen to the push settings, saying what they are set to. */
export const PushSettingsRow: React.FC<{ locale: Locale }> = ({ locale }) => {
  const { state } = usePushOnDevice(locale);
  const switches = usePushSwitches();

  return (
    <Link
      href="/app/settings/push"
      className="hover:bg-quiet focus-visible:focus-row relative block transition-colors"
    >
      <SettingsRow
        title={pushSettingsTitle[locale]}
        subtitle={
          state === 'on' && switches !== undefined
            ? chosenText(switches, locale)
            : pushOnDeviceText[state][locale]
        }
        action={<ChevronRight className="h-5 w-5 text-green-500" aria-hidden="true" />}
      />
    </Link>
  );
};
