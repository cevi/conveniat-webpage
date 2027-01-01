'use client';

import {
  useChangesSinceConfirmation,
  useConfirmOpenEntry,
} from '@/features/payload-cms/payload-cms/components/entry-confirmation/use-entry-confirmation';
import { languageStatusClasses } from '@/features/payload-cms/payload-cms/components/multi-lang-publishing/publishing-status';
import { documentControlButtonClasses } from '@/features/payload-cms/payload-cms/components/shared/document-control-button-styles';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type { EntryValueChange } from '@/features/payload-cms/payload-cms/endpoints/entry-confirmation';
import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import { programmeLabels } from '@/features/schedule/constants/schedule-labels';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import {
  Banner,
  FormSubmit,
  toast,
  useDocumentInfo,
  useFormFields,
  useFormModified,
  useTranslation,
} from '@payloadcms/ui';
import type { DefaultCellComponentProps } from 'payload';
import type React from 'react';
import { useState } from 'react';

const texts = {
  provisional: { de: 'provisorisch', en: 'provisional', fr: 'provisoire' },
  confirmed: { de: 'bestätigt', en: 'confirmed', fr: 'confirmé' },
  confirm: { de: 'Bestätigen', en: 'Confirm', fr: 'Confirmer' },
  takeBack: {
    de: 'Auf provisorisch setzen',
    en: 'Set to provisional',
    fr: 'Remettre à provisoire',
  },
  saveFirst: {
    de: 'Speichere zuerst deine Änderungen.',
    en: 'Save your changes first.',
    fr: "Enregistre d'abord tes modifications.",
  },
  failed: {
    de: 'Das hat nicht geklappt. Der Stand ist noch derselbe.',
    en: 'That did not work. The status is still the same.',
    fr: "Cela n'a pas fonctionné. L'état est resté le même.",
  },
  isConfirmed: { de: 'Block bestätigt.', en: 'Block confirmed.', fr: 'Bloc confirmé.' },
  isProvisional: {
    de: 'Der Block ist wieder provisorisch.',
    en: 'The block is provisional again.',
    fr: 'Le bloc est de nouveau provisoire.',
  },
  changedSince: {
    de: 'Seit der letzten Bestätigung geändert. Stimmt der Block so, bestätige ihn nochmals.',
    en: 'Changed since it was last confirmed. If the block is right, confirm it again.',
    fr: 'Modifié depuis la dernière confirmation. Si le bloc est juste, confirme-le à nouveau.',
  },
} as const satisfies Record<string, StaticTranslationString>;

const fieldLabels = {
  date: { de: 'Datum', en: 'Date', fr: 'Date' },
  time: { de: 'Zeit', en: 'Time', fr: 'Heure' },
  location: { de: 'Ort', en: 'Place', fr: 'Lieu' },
  quartiere: { de: 'Quartiere', en: 'Quartiere', fr: 'Quartiere' },
} as const satisfies Record<EntryValueChange['field'], StaticTranslationString>;

type Look = 'provisional' | 'changed' | 'confirmed';

const lookOf = (status: unknown, confirmedAt: unknown): Look => {
  if (status === 'confirmed') return 'confirmed';
  return typeof confirmedAt === 'string' && confirmedAt !== '' ? 'changed' : 'provisional';
};

/**
 * The boxes of the publishing status of a page: green, amber once something changed since the
 * confirmation, and grey for a block nobody has confirmed.
 */
const ConfirmationBadge: React.FC<{ look: Look; locale: Locale }> = ({ look, locale }) => (
  <span
    className={cn(
      languageStatusClasses({ published: look !== 'provisional', outdated: look === 'changed' }),
      'me-0 inline-block whitespace-nowrap',
      look === 'provisional' &&
        'border-gray-300 text-gray-600 dark:border-gray-600 dark:text-gray-300',
    )}
  >
    {(look === 'confirmed' ? texts.confirmed : texts.provisional)[locale]}
  </span>
);

/** List column "Stand". */
export const ConfirmationCell: React.FC<DefaultCellComponentProps> = ({ cellData, rowData }) => {
  const { i18n } = useTranslation();
  const { confirmedAt } = rowData as Partial<CampScheduleEntry>;
  return (
    <ConfirmationBadge
      look={lookOf(cellData, confirmedAt)}
      locale={resolveAdminLocale(i18n.language)}
    />
  );
};

const useLook = (): Look =>
  useFormFields(([fields]) =>
    lookOf(fields['confirmationStatus']?.value, fields['confirmedAt']?.value),
  );

/** Beside the save button: whether the block is confirmed, and the button that changes it. */
export const ConfirmationControls: React.FC = () => {
  const { id, hasSavePermission, isTrashed } = useDocumentInfo();
  const { i18n } = useTranslation();
  const locale = resolveAdminLocale(i18n.language);
  const modified = useFormModified();
  const look = useLook();
  const setConfirmed = useConfirmOpenEntry();
  const [isBusy, setIsBusy] = useState(false);

  const change = async (confirmed: boolean): Promise<void> => {
    // the stored time and place are confirmed, not what is typed and not saved yet
    if (modified) {
      toast.error(texts.saveFirst[locale]);
      return;
    }
    setIsBusy(true);
    try {
      await setConfirmed(confirmed);
      toast.success((confirmed ? texts.isConfirmed : texts.isProvisional)[locale]);
    } catch (error) {
      // Payload names the field when an older block lacks one that is required by now
      const reason = error instanceof Error ? error.message : '';
      toast.error(reason === '' ? texts.failed[locale] : reason);
    } finally {
      setIsBusy(false);
    }
  };

  const badge = <ConfirmationBadge look={look} locale={locale} />;
  if (id === undefined || hasSavePermission !== true || isTrashed === true) return badge;
  const isConfirmed = look === 'confirmed';
  return (
    <div className="flex flex-wrap items-center gap-3">
      {badge}
      <FormSubmit
        type="button"
        size="medium"
        disabled={isBusy}
        className={
          isConfirmed
            ? documentControlButtonClasses.neutral('bg-transparent text-(--theme-elevation-800)')
            : documentControlButtonClasses.publish()
        }
        onClick={() => void change(!isConfirmed)}
      >
        {(isConfirmed ? texts.takeBack : texts.confirm)[locale]}
      </FormSubmit>
    </div>
  );
};

/** "Sa., 24.07." */
export const formatDay = (day: string, locale: Locale): string =>
  new Intl.DateTimeFormat(`${locale}-CH`, {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(day));

const formatValue = (field: EntryValueChange['field'], value: string, locale: Locale): string => {
  if (value === '') return field === 'quartiere' ? programmeLabels.wholeCamp[locale] : '–';
  if (field === 'date') return formatDay(value, locale);
  return field === 'time' ? value.replace(' - ', '–') : value;
};

/** Each value that differs from the confirmed one, before and after. */
export const ConfirmationChangeList: React.FC<{
  changes: EntryValueChange[];
  locale: Locale;
}> = ({ changes, locale }) => (
  <>
    {changes.map(({ field, from, to }) => (
      <span key={field} className="block tabular-nums">
        {fieldLabels[field][locale]}: <s>{formatValue(field, from, locale)}</s> →{' '}
        <strong>{formatValue(field, to, locale)}</strong>
      </span>
    ))}
  </>
);

/**
 * The field `confirmationStatus`: a notice above a block that changed since its confirmation,
 * nothing on every other one. The badge beside the save button says the rest.
 */
export const ConfirmationNotice: React.FC = () => {
  const { id } = useDocumentInfo();
  const { i18n } = useTranslation();
  const locale = resolveAdminLocale(i18n.language);
  const modified = useFormModified();
  const isChanged = useLook() === 'changed';
  const changes = useChangesSinceConfirmation(String(id), locale, isChanged && !modified);
  if (!isChanged) return <></>;
  return (
    <Banner type="info">
      <ConfirmationChangeList changes={changes} locale={locale} />
      <span className="mt-1 block first:mt-0">{texts.changedSince[locale]}</span>
    </Banner>
  );
};
