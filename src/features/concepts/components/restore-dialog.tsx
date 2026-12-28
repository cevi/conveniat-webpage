'use client';

import { Button } from '@/components/ui/buttons/button';
import type { HistoryAction } from '@/features/concepts/components/concept-context';
import { useConcept } from '@/features/concepts/components/concept-context';
import { ConceptDialog, dialogTitleClassName } from '@/features/concepts/components/concept-dialog';
import { mutedClassName } from '@/features/concepts/components/concept-styles';
import { GuestNameForm } from '@/features/concepts/components/guest-name-form';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { useRestorePage, useUndoTextChange } from '@/features/concepts/hooks/use-concept-history';
import { useGuestName } from '@/features/concepts/hooks/use-guest-name';
import { useModal } from '@/features/concepts/hooks/use-modal';
import type { ConceptTextKey } from '@/features/concepts/texts';
import { conceptText, formatConceptDateTime } from '@/features/concepts/texts';
import { quoted } from '@/features/concepts/utils/history-text';
import { userErrorMessage } from '@/utils/user-error-message';
import { Loader2 } from 'lucide-react';
import type React from 'react';

const NAME_FIELD_ID = 'verlauf-name';

const TEXTS = {
  page: { title: 'restorePageTitle', hint: 'restorePageHint', confirm: 'restore' },
  topic: { title: 'restoreTopicTitle', hint: 'restoreTopicHint', confirm: 'restore' },
  undo: { title: 'undoTitle', hint: 'undoHint', confirm: 'undo' },
} as const satisfies Record<HistoryAction['kind'], Record<string, ConceptTextKey>>;

/** Asks before an old state comes back for everybody. A guest says who they are first. */
export const RestoreDialog: React.FC<{
  action: HistoryAction;
  /** the time of the state */
  at: string;
  topicTitle: string;
  onDone: () => void;
  onClose: () => void;
}> = ({ action, at, topicTitle, onDone, onClose }) => {
  const { slug, locale, viewer } = useConcept().page;
  const dialog = useModal();
  const { name, save } = useGuestName();
  const undo = useUndoTextChange(slug);
  const restore = useRestorePage(slug);
  const { isPending, error } = action.kind === 'undo' ? undo : restore;

  const texts = TEXTS[action.kind];
  const params = { topic: quoted(topicTitle, locale), date: formatConceptDateTime(at, locale) };
  const title = conceptText(texts.title, locale, params);
  const confirm = (): void => {
    const shared = { slug, ...(name === undefined ? {} : { guest: name }) };
    if (action.kind === 'undo') {
      undo.mutate({ ...shared, id: action.id }, { onSuccess: onDone });
    } else {
      const topic = action.kind === 'topic' ? { topic: action.topic } : {};
      restore.mutate({ ...shared, at, ...topic }, { onSuccess: onDone });
    }
  };

  return (
    <ConceptDialog dialog={dialog} title={title} onClose={onClose}>
      <h2 className={dialogTitleClassName}>{title}</h2>
      <p>{conceptText(texts.hint, locale, params)}</p>
      <p className={mutedClassName}>{conceptText('restoreIsSafe', locale)}</p>
      {viewer.kind === 'guest' && name === undefined ? (
        <GuestNameForm
          name={undefined}
          firstFieldId={NAME_FIELD_ID}
          onSave={save}
          onCancel={() => dialog.current?.close()}
        />
      ) : (
        <>
          {error !== null && (
            <p role="alert" className="text-danger-text text-[14px]">
              {userErrorMessage(error, locale, conceptErrorTexts)}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-[8px] max-sm:flex-col-reverse">
            <Button
              variant="outlined"
              size="touch"
              className="h-[46px]"
              onClick={() => dialog.current?.close()}
            >
              {conceptText('cancel', locale)}
            </Button>
            <Button
              variant="primary"
              size="touch"
              className="h-[46px]"
              autoFocus
              disabled={isPending}
              aria-busy={isPending}
              onClick={confirm}
            >
              {isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
              {conceptText(texts.confirm, locale)}
            </Button>
          </div>
        </>
      )}
    </ConceptDialog>
  );
};
