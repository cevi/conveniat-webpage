'use client';

import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type {
  EntryMoveNotification,
  EntryMovePreview,
} from '@/features/payload-cms/payload-cms/endpoints/entry-move';
import type { EntryMove } from '@/features/schedule/api/notify-moved-entry';
import { formatCampMoment } from '@/features/schedule/utils/format-camp-moment';
import type { Locale, StaticTranslationString } from '@/types/types';
import {
  FormSubmit,
  toast,
  useDocumentInfo,
  useEditDepth,
  useForm,
  useFormModified,
  useHotkey,
  useOperation,
  useTranslation,
} from '@payloadcms/ui';
import type React from 'react';
import { useRef, useState } from 'react';

const texts = {
  movedTitle: {
    de: 'Der Beginn wird verschoben',
    en: 'The start is moved',
    fr: 'Le début est déplacé',
  },
  saveOnly: { de: 'Nur speichern', en: 'Save only', fr: 'Enregistrer seulement' },
  saving: { de: 'Wird gespeichert …', en: 'Saving …', fr: 'Enregistrement …' },
  countFailedTitle: {
    de: 'Ohne Benachrichtigung speichern?',
    en: 'Save without telling anybody?',
    fr: 'Enregistrer sans prévenir personne ?',
  },
  countFailed: {
    de: 'Es konnte nicht geprüft werden, ob jemand eine Erinnerung hat oder eingeschrieben ist. Beim Speichern geht kein Push raus.',
    en: 'We could not check whether anybody has a reminder or is enrolled. Saving sends no push.',
    fr: "Impossible de vérifier si quelqu'un a un rappel ou est inscrit. L'enregistrement n'envoie aucun push.",
  },
  sendFailedTitle: {
    de: 'Gespeichert, aber niemand wurde benachrichtigt',
    en: 'Saved, but nobody was told',
    fr: "Enregistré, mais personne n'a été prévenu",
  },
  sendFailed: {
    de: 'Der neue Beginn ist gespeichert. Der Push konnte nicht gesendet werden.',
    en: 'The new start is saved. The push could not be sent.',
    fr: "Le nouveau début est enregistré. Le push n'a pas pu être envoyé.",
  },
  sendAgain: { de: 'Nochmals senden', en: 'Send again', fr: 'Renvoyer' },
} as const satisfies Record<string, StaticTranslationString>;

const moveMessage = (locale: Locale, { from, to, affected, reached }: EntryMove): string => {
  const change = `${formatCampMoment(new Date(from), locale)} → ${formatCampMoment(new Date(to), locale)}`;
  const people = {
    de: `${String(affected)} ${affected === 1 ? 'Person hat' : 'Personen haben'} eine Erinnerung oder ${affected === 1 ? 'ist' : 'sind'} eingeschrieben. ${String(reached)} davon ${reached === 1 ? 'bekommt' : 'bekommen'} einen Push.`,
    en: `${String(affected)} ${affected === 1 ? 'person has' : 'people have'} a reminder or ${affected === 1 ? 'is' : 'are'} enrolled. ${String(reached)} of them ${reached === 1 ? 'gets' : 'get'} a push.`,
    fr: `${String(affected)} ${affected === 1 ? 'personne a un rappel ou est inscrite' : 'personnes ont un rappel ou sont inscrites'}. ${String(reached)} ${reached === 1 ? 'recevra' : 'recevront'} un push.`,
  }[locale];
  return `${change}\n\n${people}`;
};

const saveAndNotifyLabel = (locale: Locale, count: number): string =>
  ({
    de: `Speichern und ${String(count)} ${count === 1 ? 'Person' : 'Personen'} benachrichtigen`,
    en: `Save and notify ${String(count)} ${count === 1 ? 'person' : 'people'}`,
    fr: `Enregistrer et prévenir ${String(count)} ${count === 1 ? 'personne' : 'personnes'}`,
  })[locale];

const notifiedMessage = (locale: Locale, count: number): string =>
  ({
    de: `Push an ${String(count)} ${count === 1 ? 'Person' : 'Personen'} gesendet.`,
    en: `Push sent to ${String(count)} ${count === 1 ? 'person' : 'people'}.`,
    fr: `Push envoyé à ${String(count)} ${count === 1 ? 'personne' : 'personnes'}.`,
  })[locale];

type Question = { about: 'move'; move: EntryMove } | { about: 'countFailed' | 'sendFailed' };

const fetchJson = async <Answer,>(url: string, method: 'GET' | 'POST'): Promise<Answer> => {
  const response = await fetch(url, { method, credentials: 'include' });
  if (!response.ok) throw new Error(`${method} answered ${String(response.status)}`);
  return (await response.json()) as Answer;
};

/**
 * The save button of a programme block and a Schichteinsatz. A save that moves the start asks
 * first whether the people with a reminder, and those enrolled, get a push about it, and says
 * how many that are. Every other save goes through like Payload's own button.
 */
export const EntryMoveSaveButton: React.FC = () => {
  const { id, collectionSlug, uploadStatus } = useDocumentInfo();
  const { submit, getField } = useForm();
  const modified = useFormModified();
  const operation = useOperation();
  const editDepth = useEditDepth();
  const { i18n, t } = useTranslation();
  const locale = resolveAdminLocale(i18n.language);

  const button = useRef<HTMLButtonElement>(null);
  const [question, setQuestion] = useState<Question>();
  const [isBusy, setIsBusy] = useState(false);

  const disabled =
    isBusy ||
    question !== undefined ||
    (operation === 'update' && !modified) ||
    uploadStatus === 'uploading';

  useHotkey({ cmdCtrlKey: true, editDepth, keyCodes: ['s'] }, (event) => {
    event.preventDefault();
    event.stopPropagation();
    button.current?.click();
  });

  const moveUrl = `/api/${String(collectionSlug)}/${String(id)}/move`;

  /** Runs one step with the buttons off, so a double click cannot run it twice. */
  const runBusy = async (step: () => Promise<void>): Promise<void> => {
    setIsBusy(true);
    try {
      await step();
    } finally {
      setIsBusy(false);
    }
  };

  const save = async (): Promise<boolean> => {
    setQuestion(undefined);
    const result = await submit();
    return result?.res.ok === true;
  };

  const notify = async (): Promise<void> => {
    try {
      const { notified } = await fetchJson<EntryMoveNotification>(moveUrl, 'POST');
      setQuestion(undefined);
      toast.success(notifiedMessage(locale, notified));
    } catch {
      setQuestion({ about: 'sendFailed' });
    }
  };

  const askOrSave = async (): Promise<void> => {
    if (operation !== 'update') {
      await save();
      return;
    }
    const { value: date } = getField('timeslot.date');
    const { value: time } = getField('timeslot.time');
    // a time slot without a date or a time is refused by the save itself
    if (typeof date !== 'string' || typeof time !== 'string') {
      await save();
      return;
    }
    const query = new URLSearchParams({ date, time });
    let move: EntryMove | undefined;
    try {
      ({ move } = await fetchJson<EntryMovePreview>(`${moveUrl}?${query.toString()}`, 'GET'));
    } catch {
      setQuestion({ about: 'countFailed' });
      return;
    }
    // with nobody to reach there is nothing to decide
    if (move === undefined || move.reached === 0) await save();
    else setQuestion({ about: 'move', move });
  };

  const saveAndNotify = async (): Promise<void> => {
    if (await save()) await notify();
  };

  return (
    <>
      <FormSubmit
        buttonId="action-save"
        disabled={disabled}
        onClick={() => void runBusy(askOrSave)}
        ref={button}
        size="medium"
        type="button"
      >
        {t('general:save')}
      </FormSubmit>
      {question?.about === 'move' && (
        <ConfirmationModal
          isOpen
          onClose={() => setQuestion(undefined)}
          onConfirm={() => runBusy(saveAndNotify)}
          alternative={{
            label: texts.saveOnly[locale],
            onSelect: () => runBusy(async () => void (await save())),
          }}
          isSubmitting={isBusy}
          submittingText={texts.saving[locale]}
          locale={locale}
          title={texts.movedTitle[locale]}
          message={moveMessage(locale, question.move)}
          confirmLabel={saveAndNotifyLabel(locale, question.move.reached)}
        />
      )}
      {question?.about === 'countFailed' && (
        <ConfirmationModal
          isOpen
          onClose={() => setQuestion(undefined)}
          onConfirm={() => runBusy(async () => void (await save()))}
          isSubmitting={isBusy}
          submittingText={texts.saving[locale]}
          locale={locale}
          title={texts.countFailedTitle[locale]}
          message={texts.countFailed[locale]}
          confirmLabel={texts.saveOnly[locale]}
        />
      )}
      {question?.about === 'sendFailed' && (
        <ConfirmationModal
          isOpen
          onClose={() => setQuestion(undefined)}
          onConfirm={() => runBusy(notify)}
          isSubmitting={isBusy}
          submittingText={texts.sendAgain[locale]}
          locale={locale}
          title={texts.sendFailedTitle[locale]}
          message={texts.sendFailed[locale]}
          confirmLabel={texts.sendAgain[locale]}
        />
      )}
    </>
  );
};
