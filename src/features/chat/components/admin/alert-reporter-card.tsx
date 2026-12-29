import {
  iconButtonClasses,
  outlineButtonClasses,
} from '@/features/chat/components/admin/admin-chat-styles';
import { useAlertReporter } from '@/features/chat/hooks/use-alert-reporter';
import type { Locale, StaticTranslationString } from '@/types/types';
import { formatInternationalPhoneNumber } from '@/utils/international-phone-number';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import { BriefcaseBusiness, Phone, Tent } from 'lucide-react';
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

const Fact: React.FC<{ icon: LucideIcon; label: string; value: string; emptyText: string }> = ({
  icon: Icon,
  label,
  value,
  emptyText,
}) => (
  <div className="flex gap-[8px] py-[2px]">
    <Icon className="mt-[2px] size-[16px] shrink-0 text-(--theme-elevation-600)" aria-hidden />
    <span className={cn('min-w-0 wrap-anywhere', { 'text-(--theme-elevation-600)': value === '' })}>
      <span className="sr-only">{label}: </span>
      {value === '' ? emptyText : value}
    </span>
  </div>
);

interface AlertReporterProperties {
  chatId: string;
  locale: Locale;
}

/** Who raised the alert, with the number they left to be called back on. */
export const AlertReporterCard: React.FC<AlertReporterProperties> = ({ chatId, locale }) => {
  const reporter = useAlertReporter(chatId);
  if (!reporter) return <></>;

  const { name, hof, funktion, phoneNumber } = reporter;
  return (
    <section className="ph-no-capture mx-[8px] mb-[12px] rounded-[10px] border border-solid border-(--theme-elevation-150) px-[14px] py-[12px] text-[14px] leading-[20px]">
      <h3 className="m-0 mb-[6px] text-[14px] leading-[20px] font-semibold wrap-anywhere">
        {raisedByText[locale].replace('{name}', () => name)}
      </h3>
      <Fact
        icon={BriefcaseBusiness}
        label={funktionLabel[locale]}
        value={funktion}
        emptyText={noFunktionText[locale]}
      />
      <Fact icon={Tent} label={hofLabel[locale]} value={hof} emptyText={noHofText[locale]} />
      <div className="mt-[10px] flex flex-wrap items-center justify-between gap-x-[12px] gap-y-[8px] border-0 border-t border-solid border-(--theme-elevation-150) pt-[10px]">
        {typeof phoneNumber === 'string' ? (
          <>
            <span className="font-semibold whitespace-nowrap tabular-nums">
              {formatInternationalPhoneNumber(phoneNumber)}
            </span>
            <a href={`tel:${phoneNumber}`} className={cn(outlineButtonClasses, 'no-underline')}>
              <Phone className="size-[16px]" aria-hidden />
              {callText[locale]}
            </a>
          </>
        ) : (
          <span className="text-(--theme-elevation-600)">
            {(phoneNumber === null ? noPhoneText : phoneHiddenText)[locale]}
          </span>
        )}
      </div>
    </section>
  );
};

/** Calls whoever raised the alert, from the header, where it stays while the messages scroll. */
export const CallReporterButton: React.FC<AlertReporterProperties> = ({ chatId, locale }) => {
  const reporter = useAlertReporter(chatId);
  if (typeof reporter?.phoneNumber !== 'string') return <></>;

  const label = callPersonText[locale].replace('{name}', () => reporter.name);
  return (
    <a
      href={`tel:${reporter.phoneNumber}`}
      aria-label={label}
      title={label}
      className={cn(
        iconButtonClasses,
        'ph-no-capture bg-(--theme-elevation-800) text-(--theme-elevation-0) hover:bg-(--theme-elevation-700)',
      )}
    >
      <Phone className="size-[18px]" aria-hidden />
    </a>
  );
};
