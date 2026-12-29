import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { formatInternationalPhoneNumber } from '@/utils/international-phone-number';
import { cn } from '@/utils/tailwindcss-override';
import { useQuery } from '@tanstack/react-query';
import { Phone } from 'lucide-react';
import type React from 'react';

const titleText: StaticTranslationString = {
  de: 'Wer hat den Alarm ausgelöst',
  en: 'Who raised the alarm',
  fr: 'Qui a déclenché l’alerte',
};

const labels = {
  name: { de: 'Name', en: 'Name', fr: 'Nom' },
  hof: { de: 'Hof', en: 'Hof', fr: 'Hof' },
  funktion: { de: 'Funktion', en: 'Function', fr: 'Fonction' },
  phone: { de: 'Handy', en: 'Mobile', fr: 'Portable' },
} satisfies Record<string, StaticTranslationString>;

const noHofText: StaticTranslationString = {
  de: 'Keinem Hof zugeteilt',
  en: 'Not assigned to a Hof',
  fr: 'Attribué·e à aucun Hof',
};

const noFunktionText: StaticTranslationString = {
  de: 'Keine Funktion im Lager',
  en: 'No function at the camp',
  fr: 'Aucune fonction au camp',
};

const noPhoneText: StaticTranslationString = {
  de: 'Nicht hinterlegt',
  en: 'Not left',
  fr: 'Non renseigné',
};

const phoneHiddenText: StaticTranslationString = {
  de: 'Sieht nur die Einsatzzentrale',
  en: 'Only the Einsatzzentrale sees it',
  fr: 'Visible seulement pour l’Einsatzzentrale',
};

const Fact: React.FC<{ label: string; isMissing?: boolean; children: React.ReactNode }> = ({
  label,
  isMissing = false,
  children,
}) => (
  <>
    <dt className="text-(--theme-elevation-600)">{label}</dt>
    <dd
      className={cn('m-0 min-w-0 wrap-anywhere', {
        'text-(--theme-elevation-600)': isMissing,
        'font-medium': !isMissing,
      })}
    >
      {children}
    </dd>
  </>
);

/** Who raised the alert, with the number they left to be called back on. */
export const AlertReporterCard: React.FC<{ chatId: string; locale: Locale }> = ({
  chatId,
  locale,
}) => {
  const trpc = useTRPC();
  const { data: reporter } = useQuery(
    trpc.admin.getAlertReporter.queryOptions(
      { chatId },
      // a private number stays out of the cache the browser keeps on its disk
      { meta: { persist: false }, staleTime: 0 },
    ),
  );
  if (!reporter) return <></>;

  const { name, hof, funktion, phoneNumber } = reporter;
  return (
    <section
      aria-label={titleText[locale]}
      className="ph-no-capture mt-[12px] rounded-[8px] bg-(--theme-elevation-50) px-[12px] py-[10px]"
    >
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-[14px] gap-y-[4px]">
        <Fact label={labels.name[locale]}>{name}</Fact>
        <Fact label={labels.hof[locale]} isMissing={hof === ''}>
          {hof === '' ? noHofText[locale] : hof}
        </Fact>
        <Fact label={labels.funktion[locale]} isMissing={funktion === ''}>
          {funktion === '' ? noFunktionText[locale] : funktion}
        </Fact>
        <Fact label={labels.phone[locale]} isMissing={typeof phoneNumber !== 'string'}>
          {typeof phoneNumber === 'string' ? (
            <a
              href={`tel:${phoneNumber}`}
              className="-my-[10px] inline-flex items-center gap-[6px] py-[10px] font-semibold text-(--theme-elevation-800) tabular-nums underline underline-offset-2"
            >
              <Phone className="size-[14px]" aria-hidden />
              {formatInternationalPhoneNumber(phoneNumber)}
            </a>
          ) : (
            (phoneNumber === null ? noPhoneText : phoneHiddenText)[locale]
          )}
        </Fact>
      </dl>
    </section>
  );
};
