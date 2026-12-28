'use client';

import { Button } from '@/components/ui/buttons/button';
import { useConcept } from '@/features/concepts/components/concept-context';
import { mutedClassName } from '@/features/concepts/components/concept-styles';
import { HistoryTimeline } from '@/features/concepts/components/history-timeline';
import { conceptText, formatConceptDate, formatHistoryTime } from '@/features/concepts/texts';
import type { ConceptHistory } from '@/features/concepts/types';
import { stopText } from '@/features/concepts/utils/history-text';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronLeft, ChevronRight, Undo2 } from 'lucide-react';
import type React from 'react';

/**
 * The way through the history, at the foot of the page: when and what, the line with every change,
 * and the way back to today.
 */
export const HistoryDock: React.FC<{
  history: ConceptHistory | undefined;
  index: number;
  hasFailed: boolean;
  onSelect: (index: number) => void;
  onClose: () => void;
}> = ({ history, index, hasFailed, onSelect, onClose }) => {
  const { page, past } = useConcept();
  const { locale } = page;
  const stops = history?.stops ?? [];
  const stop = stops[index];
  const isInexact = history?.exactSince !== undefined && (stop?.at ?? '') < history.exactSince;
  const mayRestorePage = past?.isLatest === false && past.restorable.page;
  const status = conceptText(hasFailed ? 'historyFailed' : 'historyLoading', locale);
  const stepButton = (
    to: number,
    label: 'earlier' | 'later',
    icon: React.ReactNode,
  ): React.ReactNode => (
    <Button
      variant="outlined"
      size="touchIcon"
      className="h-[44px] w-[44px] rounded-[10px]"
      aria-label={conceptText(label, locale)}
      disabled={stops[to] === undefined}
      onClick={() => onSelect(to)}
    >
      {icon}
    </Button>
  );
  return (
    <section
      aria-label={conceptText('history', locale)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#cfd9d3] bg-white px-[14px] pt-[12px] pb-[max(12px,env(safe-area-inset-bottom))] text-[14.5px] leading-[1.4] text-[#22322a] shadow-[0_-6px_24px_#0000001f] max-sm:rounded-t-[16px] sm:px-[24px]"
    >
      <div className="mx-auto grid max-w-[1240px] grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-[8px] gap-y-[4px] sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] sm:gap-x-[12px]">
        <div className="min-w-0 max-sm:col-span-full max-sm:row-start-1 sm:col-start-3">
          <p className="text-[16px] font-bold sm:text-[17px]">
            {stop === undefined ? status : formatHistoryTime(stop.at, locale)}
          </p>
          {stop !== undefined && (
            <p className={cn(mutedClassName, 'line-clamp-2 [overflow-wrap:anywhere]')}>
              {hasFailed ? status : stopText(stop, locale)}
            </p>
          )}
        </div>
        <div className="max-sm:row-start-4 sm:col-start-1 sm:row-start-1">
          {stepButton(index - 1, 'earlier', <ChevronLeft aria-hidden="true" />)}
        </div>
        <div className="max-sm:row-start-4 sm:col-start-2 sm:row-start-1">
          {stepButton(index + 1, 'later', <ChevronRight aria-hidden="true" />)}
        </div>
        {mayRestorePage && (
          <Button
            variant="quiet"
            size="touch"
            className="h-[44px] max-sm:row-start-4 max-sm:w-[44px] max-sm:px-0 sm:col-start-4 sm:row-start-1"
            aria-label={conceptText('restorePage', locale)}
            title={conceptText('restorePage', locale)}
            onClick={() => past.ask({ kind: 'page' })}
          >
            <Undo2 aria-hidden="true" />
            <span className="max-lg:hidden">{conceptText('restorePage', locale)}</span>
          </Button>
        )}
        <Button
          variant="primary"
          size="touch"
          className={cn(
            'h-[44px] max-sm:col-start-3 max-sm:row-start-4 sm:col-start-5 sm:row-start-1',
            !mayRestorePage && 'max-sm:col-span-2',
          )}
          onClick={onClose}
        >
          {conceptText('backToToday', locale)}
        </Button>
        {stops.length > 0 && (
          <div className="col-span-full max-sm:row-start-2 sm:row-start-2">
            <HistoryTimeline stops={stops} index={index} locale={locale} onChange={onSelect} />
          </div>
        )}
        {isInexact && (
          <p
            className={cn(
              mutedClassName,
              'col-span-full text-[12.5px] leading-[1.35] max-sm:row-start-3 sm:row-start-3',
            )}
          >
            {conceptText('historyNotExact', locale, {
              date: formatConceptDate(history.exactSince ?? '', locale),
            })}
          </p>
        )}
      </div>
    </section>
  );
};
