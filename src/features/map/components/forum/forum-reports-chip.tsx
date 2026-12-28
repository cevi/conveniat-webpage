'use client';

import { forumMapText } from '@/features/map/components/forum/forum-map-texts';
import {
  setForumReportsShown,
  useForumAvailable,
  useForumReportsShown,
} from '@/features/map/components/forum/use-forum-reports-layer';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { MessageCircleQuestion, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import type React from 'react';

/**
 * The chip that shows the forum's reports on the map and takes them away again. It shows 36px and
 * takes a tap on 44px. It needs no props and renders nothing where there is no forum to show or
 * while the composer picks a spot, so it fits at the end of any row of chips on the map.
 */
export const ForumReportsChip: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const isPicking = useSearchParams().get('pickForum') === '1';
  const available = useForumAvailable(locale);
  const shown = useForumReportsShown();

  if (!available || isPicking) return <></>;
  return (
    <button
      type="button"
      aria-pressed={shown}
      onClick={() => setForumReportsShown(!shown, { remember: true })}
      className="group pointer-events-auto flex h-[44px] shrink-0 cursor-pointer items-center outline-none"
    >
      <span
        className={cn(
          'group-focus-visible:focus-ring flex h-[36px] items-center gap-[6px] rounded-full border pr-[13px] pl-[11px] text-[14px] font-semibold whitespace-nowrap shadow-[0_1px_5px_rgba(0,0,0,0.12)] transition-colors',
          shown
            ? 'border-conveniat-green bg-conveniat-green text-white group-hover:bg-green-700'
            : 'border-line group-hover:bg-quiet bg-white text-green-900',
        )}
      >
        <MessageCircleQuestion
          className={cn('h-[17px] w-[17px]', !shown && 'text-conveniat-green')}
          aria-hidden="true"
        />
        {forumMapText.reports[locale]}
        {shown && <X className="-mr-[3px] h-[15px] w-[15px]" aria-hidden="true" />}
      </span>
    </button>
  );
};
