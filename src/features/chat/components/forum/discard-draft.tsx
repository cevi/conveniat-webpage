'use client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/buttons/button';
import { forumText } from '@/features/chat/components/forum/forum-texts';
import type { Locale } from '@/types/types';
import type React from 'react';

/** "Entwurf verwerfen" beside the label of a restored text's first field. It asks first. */
export const DiscardDraft: React.FC<{
  disabled: boolean;
  onDiscard: () => void;
  locale: Locale;
}> = ({ disabled, onDiscard, locale }) => (
  <AlertDialog>
    <AlertDialogTrigger asChild>
      <Button
        variant="plain"
        size="touch"
        disabled={disabled}
        // 44px high without moving the field under it
        className="absolute -top-[1.125rem] right-0 -mr-2 px-2 pt-3 text-[13px] font-semibold"
      >
        {forumText.discardDraft[locale]}
      </Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{forumText.discardDraftQuestion[locale]}</AlertDialogTitle>
        <AlertDialogDescription>{forumText.discardDraftConsequence[locale]}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{forumText.keepDraft[locale]}</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={onDiscard}>
          {forumText.discardDraft[locale]}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
