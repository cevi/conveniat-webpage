'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import {
  labelClassNames,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { useSetItemClosed } from '@/features/concepts/hooks/use-concept-feedback';
import { conceptText } from '@/features/concepts/texts';
import type { RouterInputs } from '@/trpc/client';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import type React from 'react';

/** Marks a question or a comment as "geklärt", or opens it again. Only full admins see it. */
export const SettleButton: React.FC<{
  target: RouterInputs['concept']['setItemClosed']['target'];
  isClosed: boolean;
}> = ({ target, isClosed }) => {
  const { slug, locale, viewer, isReadOnly } = useConcept().page;
  const setClosed = useSetItemClosed(slug);
  if (isReadOnly || viewer.kind !== 'user' || !viewer.isFullAdmin) return;
  return (
    <>
      <button
        type="button"
        className={cn(textButtonClassName, labelClassNames.closed)}
        disabled={setClosed.isPending}
        onClick={() => setClosed.mutate({ slug, target, isClosed: !isClosed })}
      >
        {conceptText(isClosed ? 'reopen' : 'settle', locale)}
      </button>
      {setClosed.error !== null && (
        <p role="alert" className="text-danger-text text-[14px]">
          {userErrorMessage(setClosed.error, locale, conceptErrorTexts)}
        </p>
      )}
    </>
  );
};
