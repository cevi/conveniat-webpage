'use client';

import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import {
  andNotifyLabel,
  notifiedMessage,
  peopleMessage,
} from '@/features/payload-cms/payload-cms/components/shared/entry-push';
import { fetchJson } from '@/features/payload-cms/payload-cms/components/shared/fetch-json';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type {
  EntryCancellationChange,
  EntryCancellationNotification,
  EntryCancellationPreview,
  EntryCancellationState,
} from '@/features/payload-cms/payload-cms/endpoints/entry-cancellation';
import { formatCampMoment } from '@/features/schedule/utils/format-camp-moment';
import type { Locale, StaticTranslationString } from '@/types/types';
import {
  Banner,
  PopupList,
  toast,
  useDocumentInfo,
  useForm,
  useFormFields,
  useFormModified,
  useModal,
  useTranslation,
} from '@payloadcms/ui';
import type React from 'react';
import { useEffect, useState } from 'react';

const MODAL_SLUG = 'entry-cancellation';

const texts = {
  cancel: { de: 'Absagen', en: 'Cancel it', fr: 'Annuler' },
  reinstate: { de: 'Absage aufheben', en: 'Undo cancellation', fr: "Lever l'annulation" },
  back: { de: 'Zurück', en: 'Back', fr: 'Retour' },
  cancelOnly: { de: 'Nur absagen', en: 'Cancel only', fr: 'Annuler seulement' },
  reinstateOnly: { de: 'Nur aufheben', en: 'Undo only', fr: 'Lever seulement' },
  reinstateShort: { de: 'Aufheben', en: 'Undo', fr: 'Lever' },
  working: { de: 'Einen Moment …', en: 'One moment …', fr: 'Un instant …' },
  saveFirst: {
    de: 'Speichere zuerst deine Änderungen.',
    en: 'Save your changes first.',
    fr: "Enregistre d'abord tes modifications.",
  },
  loadFailed: {
    de: 'Es konnte nicht geprüft werden, ob jemand eine Erinnerung hat oder eingeschrieben ist.',
    en: 'We could not check whether anybody has a reminder or is enrolled.',
    fr: "Impossible de vérifier si quelqu'un a un rappel ou est inscrit.",
  },
  loadAgain: { de: 'Nochmals versuchen', en: 'Try again', fr: 'Réessayer' },
  failed: {
    de: 'Das hat nicht geklappt. Es wurde nichts geändert.',
    en: 'That did not work. Nothing was changed.',
    fr: "Cela n'a pas fonctionné. Rien n'a été modifié.",
  },
  cancelled: { de: 'Abgesagt.', en: 'Cancelled.', fr: 'Annulé.' },
  reinstated: { de: 'Absage aufgehoben.', en: 'Cancellation undone.', fr: 'Annulation levée.' },
  sendFailedTitle: {
    de: 'Niemand wurde benachrichtigt',
    en: 'Nobody was told',
    fr: "Personne n'a été prévenu",
  },
  cancelledUnsent: {
    de: 'Die Absage ist gespeichert. Der Push konnte nicht gesendet werden.',
    en: 'The cancellation is saved. The push could not be sent.',
    fr: "L'annulation est enregistrée. Le push n'a pas pu être envoyé.",
  },
  reinstatedUnsent: {
    de: 'Die Absage ist aufgehoben. Der Push konnte nicht gesendet werden.',
    en: 'The cancellation is undone. The push could not be sent.',
    fr: "L'annulation est levée. Le push n'a pas pu être envoyé.",
  },
  sendAgain: { de: 'Nochmals senden', en: 'Send again', fr: 'Renvoyer' },
  cancelledSince: {
    de: 'Abgesagt am {{moment}}',
    en: 'Cancelled on {{moment}}',
    fr: 'Annulé le {{moment}}',
  },
} as const satisfies Record<string, StaticTranslationString>;

const effects = {
  cancelBlock: {
    de: 'Der Block bleibt im Programm und ist dort als «Abgesagt» markiert.',
    en: 'The block stays in the programme, marked “Cancelled”.',
    fr: 'Le bloc reste au programme, marqué « Annulé ».',
  },
  cancelShift: {
    de: 'Der Schichteinsatz bleibt in der App und ist dort als «Abgesagt» markiert. Er zählt nicht mehr für die Höfe.',
    en: 'The shift stays in the app, marked “Cancelled”. It no longer counts for the Höfe.',
    fr: "Le service reste dans l'app, marqué « Annulé ». Il ne compte plus pour les Höfe.",
  },
  reinstateBlock: {
    de: 'Der Block findet wieder statt.',
    en: 'The block takes place again.',
    fr: 'Le bloc a de nouveau lieu.',
  },
  reinstateShift: {
    de: 'Der Schichteinsatz findet wieder statt.',
    en: 'The shift takes place again.',
    fr: 'Le service a de nouveau lieu.',
  },
} as const satisfies Record<string, StaticTranslationString>;

const titleOf = (locale: Locale, title: string, isCancelled: boolean): string =>
  isCancelled
    ? {
        de: `Absage von ${title} aufheben?`,
        en: `Undo the cancellation of ${title}?`,
        fr: `Lever l'annulation de ${title} ?`,
      }[locale]
    : { de: `${title} absagen?`, en: `Cancel ${title}?`, fr: `Annuler ${title} ?` }[locale];

const messageOf = (
  locale: Locale,
  { start, place, affected, reached }: EntryCancellationPreview,
  effect: StaticTranslationString,
): string =>
  [
    [start === undefined ? undefined : formatCampMoment(new Date(start), locale), place]
      .filter((part) => part !== undefined)
      .join(' · '),
    effect[locale],
    affected === 0 ? '' : peopleMessage(locale, { affected, reached }),
  ]
    .filter((part) => part !== '')
    .join('\n\n');

const useCancelledAt = (): string | undefined => {
  const value = useFormFields(([fields]) => fields['cancelledAt']?.value);
  return typeof value === 'string' && value !== '' ? value : undefined;
};

/** The entry in the ⋮ menu that opens the question, "Absagen" or "Absage aufheben". */
export const EntryCancellationMenuItem: React.FC = () => {
  const { id, hasSavePermission, isTrashed } = useDocumentInfo();
  const { openModal } = useModal();
  const { i18n } = useTranslation();
  const locale = resolveAdminLocale(i18n.language);
  const modified = useFormModified();
  const isCancelled = useCancelledAt() !== undefined;
  if (id === undefined || hasSavePermission !== true || isTrashed === true) return <></>;

  return (
    <PopupList.Button
      // the question names the stored time and place, not what is typed and not saved yet
      onClick={() => (modified ? void toast.error(texts.saveFirst[locale]) : openModal(MODAL_SLUG))}
    >
      {(isCancelled ? texts.reinstate : texts.cancel)[locale]}
    </PopupList.Button>
  );
};

type Step =
  | { at: 'loading' | 'loadFailed' | 'sendFailed' }
  | { at: 'asking'; preview: EntryCancellationPreview };

const EntryCancellationDialog: React.FC<{
  url: string;
  isShift: boolean;
  /** what the entry was when the question was opened */
  isCancelled: boolean;
  onChange: (cancelledAt: string | null) => void;
  onClose: () => void;
}> = ({ url, isShift, isCancelled, onChange, onClose }) => {
  const { i18n } = useTranslation();
  const locale = resolveAdminLocale(i18n.language);
  const [step, setStep] = useState<Step>({ at: 'loading' });
  const [isBusy, setIsBusy] = useState(false);
  const isLoading = step.at === 'loading';

  useEffect(() => {
    if (!isLoading) return;
    let isStale = false;
    fetchJson<EntryCancellationPreview>(url, 'GET')
      .then((preview) => {
        if (!isStale) setStep({ at: 'asking', preview });
      })
      .catch(() => {
        if (!isStale) setStep({ at: 'loadFailed' });
      });
    return (): void => {
      isStale = true;
    };
  }, [isLoading, url]);

  const notify = async (): Promise<void> => {
    setIsBusy(true);
    try {
      const { notified } = await fetchJson<EntryCancellationNotification>(url, 'POST');
      toast.success(notifiedMessage(locale, notified));
      onClose();
    } catch {
      setStep({ at: 'sendFailed' });
      setIsBusy(false);
    }
  };

  const change = async (tellPeople: boolean): Promise<void> => {
    setIsBusy(true);
    try {
      const body: EntryCancellationChange = { cancelled: !isCancelled };
      const { cancelledAt } = await fetchJson<EntryCancellationState>(url, 'PATCH', body);
      onChange(cancelledAt);
    } catch (error) {
      // Payload names the field when an older entry lacks one that is required by now
      const reason = error instanceof Error ? error.message : '';
      toast.error(reason === '' ? texts.failed[locale] : reason);
      setIsBusy(false);
      return;
    }
    if (tellPeople) {
      await notify();
      return;
    }
    toast.success((isCancelled ? texts.reinstated : texts.cancelled)[locale]);
    onClose();
  };

  const shared = {
    isOpen: true,
    onClose,
    isSubmitting: isBusy,
    submittingText: texts.working[locale],
    locale,
    cancelLabel: texts.back[locale],
  };
  const action = (isCancelled ? texts.reinstate : texts.cancel)[locale];

  if (step.at === 'sendFailed') {
    return (
      <ConfirmationModal
        {...shared}
        onConfirm={notify}
        title={texts.sendFailedTitle[locale]}
        message={(isCancelled ? texts.reinstatedUnsent : texts.cancelledUnsent)[locale]}
        confirmLabel={texts.sendAgain[locale]}
      />
    );
  }
  if (step.at !== 'asking') {
    return (
      <ConfirmationModal
        {...shared}
        onConfirm={() => setStep({ at: 'loading' })}
        title={action}
        message={(isLoading ? texts.working : texts.loadFailed)[locale]}
        confirmDisabled={isLoading}
        confirmLabel={isLoading ? action : texts.loadAgain[locale]}
      />
    );
  }

  const { preview } = step;
  let effect: StaticTranslationString;
  if (isShift) effect = isCancelled ? effects.reinstateShift : effects.cancelShift;
  else effect = isCancelled ? effects.reinstateBlock : effects.cancelBlock;
  const verb = (isCancelled ? texts.reinstateShort : texts.cancel)[locale];
  // with nobody to reach there is nothing to decide about a push
  const canNotify = preview.reached > 0;
  return (
    <ConfirmationModal
      {...shared}
      title={titleOf(locale, preview.title, isCancelled)}
      message={messageOf(locale, preview, effect)}
      onConfirm={() => change(canNotify)}
      confirmLabel={canNotify ? `${verb} ${andNotifyLabel(locale, preview.reached)}` : action}
      {...(canNotify && {
        alternative: {
          label: (isCancelled ? texts.reinstateOnly : texts.cancelOnly)[locale],
          onSelect: () => change(false),
        },
      })}
    />
  );
};

/**
 * The field `cancelledAt`: a notice on top of a cancelled entry, nothing on every other one. It
 * also holds the question the ⋮ menu opens, because the menu unmounts its entries when it closes.
 */
export const EntryCancellationField: React.FC = () => {
  const { id, collectionSlug } = useDocumentInfo();
  const { dispatchFields } = useForm();
  const { isModalOpen, closeModal } = useModal();
  const { i18n } = useTranslation();
  const locale = resolveAdminLocale(i18n.language);
  const cancelledAt = useCancelledAt();
  // the entry changes while the question is open, the question does not
  const [askedAbout, setAskedAbout] = useState<{ isCancelled: boolean }>();
  const isOpen = isModalOpen(MODAL_SLUG);
  if (isOpen && askedAbout === undefined) {
    setAskedAbout({ isCancelled: cancelledAt !== undefined });
  }
  if (!isOpen && askedAbout !== undefined) setAskedAbout(undefined);

  return (
    <>
      {cancelledAt !== undefined && (
        <Banner type="error">
          {texts.cancelledSince[locale].replace(
            '{{moment}}',
            formatCampMoment(new Date(cancelledAt), locale),
          )}
        </Banner>
      )}
      {isOpen && askedAbout !== undefined && id !== undefined && (
        <EntryCancellationDialog
          url={`/api/${String(collectionSlug)}/${String(id)}/cancellation`}
          isShift={collectionSlug === 'helper-shifts'}
          isCancelled={askedAbout.isCancelled}
          // the form keeps its own copy, which a refresh of the page does not replace
          onChange={(value) =>
            dispatchFields({
              type: 'UPDATE',
              path: 'cancelledAt',
              value: value,
              initialValue: value,
            })
          }
          onClose={() => closeModal(MODAL_SLUG)}
        />
      )}
    </>
  );
};
