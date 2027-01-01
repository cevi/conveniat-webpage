'use client';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { UnblockUserButton } from '@/features/payload-cms/payload-cms/components/user-block/unblock-user-button';
import type { ShownUserBlock } from '@/features/payload-cms/payload-cms/components/user-block/user-block-actions';
import { blockUserAction } from '@/features/payload-cms/payload-cms/components/user-block/user-block-actions';
import {
  appAccessLabel,
  blockedByText,
  blockedStateText,
  blockedToast,
  blockExplanation,
  blockText,
  blockTitle,
  failedText,
  openStateText,
  reasonHint,
  reasonLabel,
  savingText,
} from '@/features/payload-cms/payload-cms/components/user-block/user-block-texts';
import type { Locale } from '@/types/types';
import { Button, FieldLabel, Pill, TextInput, toast } from '@payloadcms/ui';
import type React from 'react';
import { useState } from 'react';

/** As much as `blockUserAction` takes. */
const MAX_REASON_LENGTH = 500;

const DATE_LOCALES: Record<Locale, string> = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH' };

/**
 * Whether a person may use the app, on the page of the user, with the button that changes it. The
 * block is no field of the user, so saving the page neither sets nor removes it.
 */
export const UserBlockPanel: React.FC<{
  userId: string;
  name: string;
  initialBlock: ShownUserBlock | undefined;
  /** Why the person cannot be blocked, in place of the button. */
  notBlockable: string | undefined;
  locale: Locale;
}> = ({ userId, name, initialBlock, notBlockable, locale }) => {
  const [block, setBlock] = useState(initialBlock);
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reason, setReason] = useState('');

  const submit = async (): Promise<void> => {
    setIsSubmitting(true);
    const stored = await blockUserAction({ userId, reason }).catch((): undefined => {});
    setIsSubmitting(false);
    setIsOpen(false);
    if (stored === undefined) {
      toast.error(failedText[locale]);
      return;
    }
    setReason('');
    setBlock(stored);
    toast.success(blockedToast[locale]);
  };

  return (
    <div className="mb-6 flex flex-col items-start gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span>{appAccessLabel[locale]}</span>
        <Pill size="small" pillStyle={block === undefined ? 'light-gray' : 'error'}>
          {(block === undefined ? openStateText : blockedStateText)[locale]}
        </Pill>
      </div>

      {block !== undefined && (
        <>
          <p className="m-0 text-(--theme-elevation-600)">
            {
              blockedByText(
                new Intl.DateTimeFormat(DATE_LOCALES[locale], {
                  dateStyle: 'short',
                  timeStyle: 'short',
                  timeZone: 'Europe/Zurich',
                }).format(block.createdAt),
                block.blockedByName,
              )[locale]
            }
          </p>
          <p className="m-0 wrap-anywhere">
            {reasonLabel[locale]}: {block.reason}
          </p>
          <UnblockUserButton
            ceviDatabaseId={block.ceviDbUuid}
            name={name}
            locale={locale}
            onUnblocked={() => setBlock(undefined)}
          />
        </>
      )}

      {block === undefined && notBlockable !== undefined && (
        <p className="m-0 text-(--theme-elevation-600)">{notBlockable}</p>
      )}

      {block === undefined && notBlockable === undefined && (
        <Button
          buttonStyle="secondary"
          className="[--btn-border:1px_solid_var(--theme-error-500)]! [--color:var(--theme-error-500)]! [--hover-btn-border:1px_solid_var(--theme-error-400)]! [--hover-color:var(--theme-error-400)]!"
          size="small"
          margin={false}
          onClick={() => setIsOpen(true)}
        >
          {blockText[locale]}
        </Button>
      )}

      <ConfirmationModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onConfirm={submit}
        title={blockTitle(name)[locale]}
        message={blockExplanation[locale]}
        confirmLabel={blockText[locale]}
        submittingText={savingText[locale]}
        confirmVariant="danger"
        confirmDisabled={reason.trim() === ''}
        isSubmitting={isSubmitting}
        locale={locale}
      >
        <FieldLabel htmlFor="field-blockReason" label={reasonLabel[locale]} required />
        <TextInput
          path="blockReason"
          value={reason}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            setReason(event.target.value.slice(0, MAX_REASON_LENGTH))
          }
        />
        <p className="m-0 mt-2 text-sm text-(--theme-elevation-600)">{reasonHint[locale]}</p>
      </ConfirmationModal>
    </div>
  );
};
