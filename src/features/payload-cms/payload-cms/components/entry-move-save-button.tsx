'use client';

import { ConfirmationChangeList } from '@/features/payload-cms/payload-cms/components/entry-confirmation/entry-confirmation';
import {
  fetchConfirmationChanges,
  useConfirmOpenEntry,
} from '@/features/payload-cms/payload-cms/components/entry-confirmation/use-entry-confirmation';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import {
  andNotifyLabel,
  notifiedMessage,
  peopleMessage,
} from '@/features/payload-cms/payload-cms/components/shared/entry-push';
import { fetchJson } from '@/features/payload-cms/payload-cms/components/shared/fetch-json';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type {
  EntryFormValues,
  EntryValueChange,
} from '@/features/payload-cms/payload-cms/endpoints/entry-confirmation';
import type {
  EntryMoveNotification,
  EntryMovePreview,
} from '@/features/payload-cms/payload-cms/endpoints/entry-move';
import type { EntryMove } from '@/features/schedule/api/notify-entry-change';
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
  save: { de: 'Speichern', en: 'Save', fr: 'Enregistrer' },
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
  confirmedTitle: {
    de: 'Ist die Änderung schon sicher?',
    en: 'Is the change certain yet?',
    fr: 'La modification est-elle déjà sûre ?',
  },
  confirmedMessage: {
    de: 'Der Block ist bestätigt. Mit dieser Änderung wird er wieder provisorisch, ausser du bestätigst ihn gleich mit.',
    en: 'The block is confirmed. This change makes it provisional again, unless you confirm it along with it.',
    fr: 'Le bloc est confirmé. Cette modification le rend de nouveau provisoire, sauf si tu le confirmes en même temps.',
  },
  saveProvisional: {
    de: 'Provisorisch speichern',
    en: 'Save as provisional',
    fr: 'Enregistrer comme provisoire',
  },
  saveConfirmed: {
    de: 'Bestätigt speichern',
    en: 'Save as confirmed',
    fr: 'Enregistrer comme confirmé',
  },
  confirmFailed: {
    de: 'Gespeichert, aber der Block ist noch provisorisch. Bestätige ihn nochmals.',
    en: 'Saved, but the block is still provisional. Confirm it again.',
    fr: 'Enregistré, mais le bloc est encore provisoire. Confirme-le à nouveau.',
  },
} as const satisfies Record<string, StaticTranslationString>;

const moveMessage = (locale: Locale, { from, to, affected, reached }: EntryMove): string => {
  const change = `${formatCampMoment(new Date(from), locale)} → ${formatCampMoment(new Date(to), locale)}`;
  return `${change}\n\n${peopleMessage(locale, { affected, reached })}`;
};

type Question =
  | { about: 'confirmation'; changes: EntryValueChange[] }
  | { about: 'move'; move: EntryMove }
  | { about: 'countFailed' | 'sendFailed' };

/**
 * The save button of a programme block and a Schichteinsatz. A save that moves the start asks
 * first whether the people with a reminder, and those enrolled, get a push about it, and says
 * how many that are. A save that changes what a block was confirmed with asks before that whether
 * the change is confirmed as well. Every other save goes through like Payload's own button.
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
  const confirmOpenEntry = useConfirmOpenEntry();
  /** the answer to the first question, for the save after the second one */
  const confirmsOnSave = useRef(false);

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
    if (result?.res.ok !== true) return false;
    if (confirmsOnSave.current) {
      await confirmOpenEntry(true).catch(() => toast.error(texts.confirmFailed[locale]));
    }
    return true;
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

  /** What the save would change about a confirmed block; nothing for every other one. */
  const findConfirmedChanges = async (): Promise<EntryValueChange[]> => {
    if (collectionSlug !== 'camp-schedule-entry' || operation !== 'update') return [];
    if (getField('confirmationStatus').value !== 'confirmed') return [];
    const values = {
      timeslot: { date: getField('timeslot.date').value, time: getField('timeslot.time').value },
      location: getField('location').value,
      quartiere: getField('quartiere').value,
    } as EntryFormValues;
    // unanswered, the save goes on: the block becomes provisional, which is the safe side
    return fetchConfirmationChanges(String(id), locale, values).catch(() => []);
  };

  const startSaving = async (): Promise<void> => {
    confirmsOnSave.current = false;
    const changes = await findConfirmedChanges();
    if (changes.length > 0) setQuestion({ about: 'confirmation', changes });
    else await askOrSave();
  };

  const answerConfirmation = async (isConfirmed: boolean): Promise<void> => {
    confirmsOnSave.current = isConfirmed;
    await askOrSave();
  };

  const saveAndNotify = async (): Promise<void> => {
    if (await save()) await notify();
  };

  return (
    <>
      <FormSubmit
        buttonId="action-save"
        disabled={disabled}
        onClick={() => void runBusy(startSaving)}
        ref={button}
        size="medium"
        type="button"
      >
        {t('general:save')}
      </FormSubmit>
      {question?.about === 'confirmation' && (
        <ConfirmationModal
          isOpen
          onClose={() => setQuestion(undefined)}
          onConfirm={() => runBusy(() => answerConfirmation(false))}
          alternative={{
            label: texts.saveConfirmed[locale],
            onSelect: () => runBusy(() => answerConfirmation(true)),
          }}
          isSubmitting={isBusy}
          submittingText={texts.saving[locale]}
          locale={locale}
          title={texts.confirmedTitle[locale]}
          message={texts.confirmedMessage[locale]}
          confirmLabel={texts.saveProvisional[locale]}
        >
          <ConfirmationChangeList changes={question.changes} locale={locale} />
        </ConfirmationModal>
      )}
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
          confirmLabel={`${texts.save[locale]} ${andNotifyLabel(locale, question.move.reached)}`}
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
