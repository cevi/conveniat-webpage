'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { conceptText } from '@/features/concepts/texts';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const Notice: React.FC<{ children: React.ReactNode; isError?: boolean; canReload?: boolean }> = ({
  children,
  isError = false,
  canReload = false,
}) => {
  const { locale } = useConcept().page;
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[8px] rounded-[12px] border px-[14px] py-[10px] text-[14.5px] shadow-lg',
        isError ? 'border-danger-line bg-danger-soft text-danger-text' : 'border-line bg-quiet',
      )}
    >
      <p className="min-w-[200px] flex-1">{children}</p>
      {canReload && (
        <Button
          variant="outlined"
          size="touch"
          className="h-[44px]"
          onClick={() => globalThis.location.reload()}
        >
          {conceptText('reload', locale)}
        </Button>
      )}
    </div>
  );
};

/** What a reader has to know wherever they are on the page, kept in sight while they scroll. */
export const PageNotices: React.FC<{ hasLostAccess: boolean }> = ({ hasLostAccess }) => {
  const { page, feedback } = useConcept();
  const { locale, isPreview, publishedAt } = page;
  const isOnline = useOnlineStatus();
  const isOutdated = !isPreview && feedback.publishedAt !== publishedAt;
  if (isOnline && !isOutdated && !hasLostAccess) return;
  return (
    <div className="sticky top-[10px] z-10 mb-[14px] grid gap-[8px]">
      {hasLostAccess && (
        <Notice isError canReload>
          {conceptErrorTexts.noAccess[locale]}
        </Notice>
      )}
      {isOutdated && !hasLostAccess && (
        <Notice canReload>{conceptText('newVersion', locale)}</Notice>
      )}
      {!isOnline && <Notice>{conceptText('offline', locale)}</Notice>}
    </div>
  );
};
