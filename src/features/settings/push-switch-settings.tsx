'use client';
import { SectionLabel } from '@/components/ui/section-label';
import { Switch } from '@/components/ui/switch';
import { SettingsCard, SettingsRow } from '@/features/settings/components/settings-row';
import { usePushSwitch } from '@/features/settings/hooks/use-push-switch';
import { ReminderTimingSettings } from '@/features/settings/reminder-timing-settings';
import type { PushSwitch } from '@/lib/push-switches';
import { PUSH_SWITCHES } from '@/lib/push-switches';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Lock } from 'lucide-react';
import type React from 'react';

const receiveForText: StaticTranslationString = {
  de: 'Push erhalten für',
  en: 'Get push for',
  fr: 'Recevoir le push pour',
};

const emergencyTitle: StaticTranslationString = {
  de: 'Notfall',
  en: 'Emergency',
  fr: 'Urgence',
};

const emergencyExplanation: StaticTranslationString = {
  de: 'Kommt immer, solange Push an ist',
  en: 'Always arrives while push is on',
  fr: 'Arrive toujours tant que le push est activé',
};

const alwaysOn: StaticTranslationString = {
  de: 'Immer an',
  en: 'Always on',
  fr: 'Toujours activé',
};

const failedText: StaticTranslationString = {
  de: 'Konnte nicht gespeichert werden. Versuche es nochmals.',
  en: 'Could not be saved. Try again.',
  fr: "N'a pas pu être enregistré. Réessaie.",
};

interface PushSwitchText {
  title: StaticTranslationString;
  explanation: StaticTranslationString;
}

/** What each switch is called and what it covers. */
export const switchTexts: Record<PushSwitch, PushSwitchText> = {
  announcements: {
    title: { de: 'Ankündigungen', en: 'Announcements', fr: 'Annonces' },
    explanation: {
      de: 'Infos vom Kernteam. Warnungen kommen immer',
      en: 'News from the core team. Warnings always arrive',
      fr: "Infos de l'équipe centrale. Les avertissements arrivent toujours",
    },
  },
  chats: {
    title: { de: 'Chats', en: 'Chats', fr: 'Chats' },
    explanation: {
      de: 'Nachrichten und Anrufe',
      en: 'Messages and calls',
      fr: 'Messages et appels',
    },
  },
  forum: {
    title: { de: 'Forum', en: 'Forum', fr: 'Forum' },
    explanation: {
      de: 'Vom Kernteam und was du abonniert hast',
      en: 'From the core team and what you follow',
      fr: "De l'équipe centrale et ce que tu suis",
    },
  },
  reminders: {
    title: { de: 'Erinnerungen', en: 'Reminders', fr: 'Rappels' },
    explanation: {
      de: 'Für Blöcke mit Erinnerung und alles, wofür du angemeldet bist',
      en: 'For blocks with a reminder and everything you are enrolled in',
      fr: 'Pour les blocs avec un rappel et tout ce à quoi tu es inscrit·e',
    },
  },
};

const PushSwitchRow: React.FC<{ name: PushSwitch; locale: Locale }> = ({ name, locale }) => {
  const { isOn, setIsOn, isSaving, isError } = usePushSwitch(name);
  const { title, explanation } = switchTexts[name];
  return (
    <SettingsRow
      title={title[locale]}
      subtitle={explanation[locale]}
      error={isError ? failedText[locale] : undefined}
      action={
        <Switch
          checked={isOn !== false}
          onCheckedChange={setIsOn}
          disabled={isOn === undefined}
          loading={isSaving}
          aria-label={title[locale]}
        />
      }
    >
      {name === 'reminders' && isOn !== false && <ReminderTimingSettings locale={locale} />}
    </SettingsRow>
  );
};

/** The emergency, which nobody can turn off while push is on. */
const EmergencyPushRow: React.FC<{ locale: Locale }> = ({ locale }) => (
  <SettingsRow
    title={emergencyTitle[locale]}
    subtitle={emergencyExplanation[locale]}
    action={
      <span className="flex items-center gap-1.5 text-[13px] font-semibold text-green-700">
        <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
        {alwaysOn[locale]}
      </span>
    }
  />
);

/** Which pushes the user gets, one switch per kind. They hold for all of the user's devices. */
export const PushSwitchSettings: React.FC<{ locale: Locale }> = ({ locale }) => (
  <section>
    <SectionLabel className="mb-2 px-1">{receiveForText[locale]}</SectionLabel>
    <SettingsCard>
      <EmergencyPushRow locale={locale} />
      {PUSH_SWITCHES.map((name) => (
        <PushSwitchRow key={name} name={name} locale={locale} />
      ))}
    </SettingsCard>
  </section>
);
