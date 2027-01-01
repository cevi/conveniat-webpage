'use client';

import { SetHideHeader } from '@/components/header/hide-header-context';
import { useGoBack } from '@/hooks/use-go-back';
import type { Locale, StaticTranslationString } from '@/types/types';
import { ArrowLeft } from 'lucide-react';
import type React from 'react';

const backText: StaticTranslationString = { de: 'Zurück', en: 'Back', fr: 'Retour' };

/**
 * The bar of an app page that is a step inside another one, like writing a post in the forum or
 * the push settings, in place of the app header: the way out is back to where it started, not
 * the menu. On a desktop the app header stays.
 */
export const SubpageHeader: React.FC<{
  title: string;
  locale: Locale;
  /** where back leads when the page was opened straight from a link or a push */
  fallbackHref: string;
  /** a smaller line under the title, e.g. whose alert it is */
  description?: string | undefined;
  /** the page's 44px icon buttons on the right, as `SetHeaderActions` has them */
  actions?: React.ReactNode;
  /** for a step the page keeps in its own address, like the open alert: it goes back itself */
  onBack?: () => void;
  /** how many things behind back have news, like the other alerts, shown on the button */
  backBadgeCount?: number;
  /** what the count means, read out with it, like "andere mit neuen Meldungen" */
  backBadgeText?: string;
}> = ({
  title,
  locale,
  fallbackHref,
  description,
  actions,
  onBack,
  backBadgeCount = 0,
  backBadgeText,
}) => {
  const goBackInHistory = useGoBack(fallbackHref);
  const goBack = onBack ?? goBackInHistory;
  const backLabel =
    backBadgeCount > 0 && backBadgeText !== undefined
      ? `${backText[locale]}, ${backBadgeCount} ${backBadgeText}`
      : backText[locale];
  return (
    // in the place of the hidden app header, which the page below still leaves room for, and
    // like it from the very top: its white reaches under the status bar, or the page scrolls
    // into view there
    <div className="border-line fixed inset-x-0 top-0 z-[110] flex h-[calc(62px+var(--app-top-inset))] items-center gap-1 border-b bg-white pt-(--app-top-inset) pr-2 pl-1 xl:hidden">
      <SetHideHeader value />
      <button
        type="button"
        onClick={goBack}
        aria-label={backLabel}
        className="focus-visible:focus-surface hover:bg-quiet relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-900"
      >
        <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
        {backBadgeCount > 0 && (
          <span
            aria-hidden="true"
            className="bg-danger absolute top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold text-white tabular-nums"
          >
            {backBadgeCount}
          </span>
        )}
      </button>
      <div className="min-w-0 flex-1 pl-1">
        <h1 className="font-heading text-heading truncate text-[17px] font-bold">{title}</h1>
        {description !== undefined && (
          <p className="truncate text-[13px] text-green-700">{description}</p>
        )}
      </div>
      {actions}
    </div>
  );
};
