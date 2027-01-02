import { buttonVariants } from '@/components/ui/buttons/button';
import { IconTile } from '@/components/ui/icon-tile';
import { AlertHofRow } from '@/features/chat/components/alert-console/alert-hof-row';
import { useAlertReporter } from '@/features/chat/hooks/use-alert-reporter';
import type { Locale, StaticTranslationString } from '@/types/types';
import { languageNameOf } from '@/utils/account-language';
import { formatInternationalPhoneNumber } from '@/utils/international-phone-number';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import { BriefcaseBusiness, Languages, Phone, Smartphone, Tent } from 'lucide-react';
import type React from 'react';

const raisedByText: StaticTranslationString = {
  de: '{name} hat alarmiert',
  en: '{name} raised the alarm',
  fr: '{name} a déclenché l’alerte',
};

const callText: StaticTranslationString = { de: 'Anrufen', en: 'Call', fr: 'Appeler' };
const callPersonText: StaticTranslationString = {
  de: '{name} anrufen',
  en: 'Call {name}',
  fr: 'Appeler {name}',
};

const funktionLabel: StaticTranslationString = { de: 'Funktion', en: 'Function', fr: 'Fonction' };
const noFunktionText: StaticTranslationString = {
  de: 'Keine Funktion im Lager',
  en: 'No function at the camp',
  fr: 'Aucune fonction au camp',
};

const hofLabel: StaticTranslationString = { de: 'Hof', en: 'Hof', fr: 'Hof' };
const noHofText: StaticTranslationString = {
  de: 'Keinem Hof zugeteilt',
  en: 'Not assigned to a Hof',
  fr: 'Attribué·e à aucun Hof',
};

const languageLabel: StaticTranslationString = { de: 'Sprache', en: 'Language', fr: 'Langue' };

const phoneLabel: StaticTranslationString = { de: 'Handy', en: 'Mobile', fr: 'Portable' };
const noPhoneText: StaticTranslationString = {
  de: 'Keine Handynummer hinterlegt',
  en: 'No mobile number left',
  fr: 'Aucun numéro de portable renseigné',
};
const phoneHiddenText: StaticTranslationString = {
  de: 'Die Handynummer sieht nur die Einsatzzentrale',
  en: 'Only the Einsatzzentrale sees the mobile number',
  fr: 'Seule l’Einsatzzentrale voit le numéro de portable',
};

const Fact: React.FC<{ icon: LucideIcon; label: string; value: string; emptyText?: string }> = ({
  icon,
  label,
  value,
  emptyText,
}) => (
  <div className="flex items-center gap-3 py-1.5">
    <IconTile icon={icon} />
    <span
      className={cn('min-w-0 text-[15px] wrap-anywhere text-green-900', {
        'text-green-700': value === '',
      })}
    >
      <span className="sr-only">{label}: </span>
      {value === '' ? emptyText : value}
    </span>
  </div>
);

interface AlertReporterProperties {
  chatId: string;
  locale: Locale;
}

/**
 * Who raised the alert, with the AVPs of their Hof and the number they left to be called back on.
 * `canAddMembers` is for an open alert and somebody who handles it.
 */
export const AlertReporterCard: React.FC<AlertReporterProperties & { canAddMembers: boolean }> = ({
  chatId,
  canAddMembers,
  locale,
}) => {
  const reporter = useAlertReporter(chatId);
  if (!reporter) return <></>;

  const { name, hof, funktion, language, phoneNumber } = reporter;
  // missing in the answer of a server that is not updated yet, which has the Hof as one line alone
  const hoefe = (reporter.hoefe as typeof reporter.hoefe | undefined) ?? [];
  let phoneText = phoneHiddenText[locale];
  if (phoneNumber === null) phoneText = noPhoneText[locale];
  if (typeof phoneNumber === 'string') phoneText = formatInternationalPhoneNumber(phoneNumber);

  return (
    <section className="ph-no-capture border-line mx-2 mb-3 rounded-[14px] border bg-white px-4 py-3">
      <h3 className="font-heading text-heading mb-1 text-[15px] font-bold wrap-anywhere">
        {raisedByText[locale].replace('{name}', () => name)}
      </h3>
      {language !== undefined && (
        <Fact
          icon={Languages}
          label={languageLabel[locale]}
          value={languageNameOf(language, locale)}
        />
      )}
      <Fact
        icon={BriefcaseBusiness}
        label={funktionLabel[locale]}
        value={funktion}
        emptyText={noFunktionText[locale]}
      />
      {hoefe.length === 0 && (
        <Fact icon={Tent} label={hofLabel[locale]} value={hof} emptyText={noHofText[locale]} />
      )}
      {hoefe.map((each) => (
        <AlertHofRow
          key={each.id}
          chatId={chatId}
          hof={each}
          reporterName={name}
          canAdd={canAddMembers}
          locale={locale}
        />
      ))}
      <Fact
        icon={Smartphone}
        label={phoneLabel[locale]}
        value={typeof phoneNumber === 'string' ? phoneText : ''}
        emptyText={phoneText}
      />
    </section>
  );
};

/**
 * Calls whoever raised the alert: the one primary action of an alert for the Einsatzzentrale. It
 * keeps its place while the number loads, and is left out for somebody who left no number or who
 * does not see it.
 */
export const CallReporterButton: React.FC<AlertReporterProperties & { className?: string }> = ({
  chatId,
  locale,
  className,
}) => {
  const reporter = useAlertReporter(chatId);
  const classes = cn(buttonVariants({ variant: 'primary', size: 'touch' }), className);
  if (reporter === undefined) {
    return (
      <button type="button" disabled className={classes}>
        <Phone aria-hidden="true" />
        {callText[locale]}
      </button>
    );
  }
  if (typeof reporter.phoneNumber !== 'string') return <></>;

  return (
    <a
      href={`tel:${reporter.phoneNumber}`}
      aria-label={callPersonText[locale].replace('{name}', () => reporter.name)}
      className={cn('ph-no-capture', classes)}
    >
      <Phone aria-hidden="true" />
      {callText[locale]}
    </a>
  );
};
