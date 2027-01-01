'use client';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { unblockUserAction } from '@/features/payload-cms/payload-cms/components/user-block/user-block-actions';
import {
  failedText,
  savingText,
  unblockedToast,
  unblockExplanation,
  unblockText,
  unblockTitle,
} from '@/features/payload-cms/payload-cms/components/user-block/user-block-texts';
import type { Locale } from '@/types/types';
import { Button, toast } from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useState } from 'react';

/** Takes the block of a person away, after a question, and reads the page again. */
export const UnblockUserButton: React.FC<{
  ceviDatabaseId: number;
  name: string;
  locale: Locale;
  onUnblocked?: () => void;
}> = ({ ceviDatabaseId, name, locale, onUnblocked }) => {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const unblock = async (): Promise<void> => {
    setIsSubmitting(true);
    const isUnblocked = await unblockUserAction(ceviDatabaseId).catch(() => false);
    setIsSubmitting(false);
    setIsOpen(false);
    if (!isUnblocked) {
      toast.error(failedText[locale]);
      return;
    }
    toast.success(unblockedToast[locale]);
    onUnblocked?.();
    router.refresh();
  };

  return (
    <>
      <Button buttonStyle="secondary" size="small" margin={false} onClick={() => setIsOpen(true)}>
        {unblockText[locale]}
      </Button>
      <ConfirmationModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onConfirm={unblock}
        title={unblockTitle(name)[locale]}
        message={unblockExplanation[locale]}
        confirmLabel={unblockText[locale]}
        submittingText={savingText[locale]}
        isSubmitting={isSubmitting}
        locale={locale}
      />
    </>
  );
};
