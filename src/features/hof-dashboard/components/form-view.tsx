'use client';

import type { HofDashboardData } from '@/features/hof-dashboard/api/hof-dashboard-data';
import { AreaIcon, FormMark, standingOf } from '@/features/hof-dashboard/components/dashboard-ui';
import { FormDetail } from '@/features/hof-dashboard/components/form-detail';
import { formatDay, translate } from '@/features/hof-dashboard/texts';
import {
  groupByDeadline,
  type FormWithProgress,
} from '@/features/hof-dashboard/utils/hof-timeline';
import { scrollBehavior } from '@/features/hof-dashboard/utils/scroll-behavior';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronLeft } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, type RefObject } from 'react';

/** Keeps the row of the open form in sight of the list, which scrolls on its own. */
const useShowCurrent = (box: RefObject<HTMLElement | null>, currentId: string): void => {
  useEffect(() => {
    const row = box.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (box.current === null || row === null || row === undefined) return;
    const { offsetTop, offsetHeight } = row;
    const { scrollTop, clientHeight } = box.current;
    if (offsetTop < scrollTop || offsetTop + offsetHeight > scrollTop + clientHeight) {
      box.current.scrollTo({ top: offsetTop - clientHeight / 2 });
    }
  }, [box, currentId]);
};

/** Every form by area, beside the one that is open; a phone goes back to the list instead. */
const FormNavigation: React.FC<{
  data: HofDashboardData;
  entries: readonly FormWithProgress[];
  currentId: string;
  onOpen: (formId: string) => void;
  locale: Locale;
}> = ({ data, entries, currentId, onOpen, locale }) => {
  const box = useRef<HTMLDivElement>(null);
  useShowCurrent(box, currentId);
  return (
    <nav
      aria-label={translate('submissions', locale)}
      className="border-line hidden border-r bg-white @min-[820px]:block"
    >
      <div
        ref={box}
        className="sticky top-[calc(var(--app-header-height)+var(--page-bar-height,0px)+var(--offline-banner-height,0px))] max-h-[calc(100dvh-var(--app-header-height)-var(--page-bar-height,0px))] overflow-y-auto px-2 pt-1 pb-4"
      >
        {data.areas.map((area) => {
          const ofArea = entries.filter(({ form }) => form.area === area.id);
          if (ofArea.length === 0) return;
          return (
            <section key={area.id}>
              <h3 className="flex items-center gap-2 px-3 pt-4 pb-1 text-sm font-semibold text-green-700">
                <AreaIcon icon={area.icon} />
                {area.label[locale]}
              </h3>
              <ul>
                {ofArea.map(({ form, progress }) => {
                  const current = form.id === currentId;
                  const due =
                    progress.deadline === undefined
                      ? undefined
                      : formatDay(progress.deadline, locale);
                  return (
                    <li key={form.id}>
                      <button
                        type="button"
                        aria-current={current ? 'page' : undefined}
                        className={cn(
                          'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-left transition focus-visible:outline-2 focus-visible:outline-green-600',
                          current ? 'bg-tint' : 'hover:bg-gray-50',
                        )}
                        onClick={() => onOpen(form.id)}
                      >
                        <FormMark progress={progress} />
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              'block text-base leading-snug text-green-900',
                              current ? 'font-semibold' : 'font-medium',
                            )}
                          >
                            {form.title}
                          </span>
                          <span className="block text-sm text-green-700 tabular-nums">
                            {standingOf(progress, locale) ?? due}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </nav>
  );
};

/**
 * A form beside the list of all of them. The forms already looked at stay mounted, so what was
 * typed into one survives a look at another, or at the list; `currentId` is undefined there.
 */
export const FormView: React.FC<{
  data: HofDashboardData;
  entries: readonly FormWithProgress[];
  currentId: string | undefined;
  /** The forms opened so far, the current one among them. */
  openedIds: ReadonlySet<string>;
  onOpen: (formId: string) => void;
  onBack: () => void;
  locale: Locale;
}> = ({ data, entries, currentId, openedIds, onOpen, onBack, locale }) => {
  const top = useRef<HTMLDivElement>(null);
  // what belongs to an info is there, and no document of the forms
  const ofInfos = new Set(
    (data.infos ?? []).flatMap((info) => info.documents.map((document) => document.id)),
  );
  const nextOf = (id: string): FormWithProgress | undefined =>
    groupByDeadline(entries.filter(({ form }) => form.id !== id))[0]?.forms[0];
  return (
    <div
      ref={top}
      data-form-screen
      hidden={currentId === undefined}
      className="scroll-mt-[calc(var(--app-header-height)+var(--page-bar-height,0px)+var(--offline-banner-height,0px)+8px)] space-y-2"
    >
      <button
        type="button"
        className="-ml-2 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2 text-base font-semibold text-green-700 hover:text-green-900 focus-visible:outline-2 focus-visible:outline-green-600"
        onClick={onBack}
      >
        <ChevronLeft aria-hidden className="h-5 w-5" />
        {translate('allForms', locale)}
      </button>
      <div className="border-line overflow-clip rounded-[14px] border bg-white @min-[820px]:grid @min-[820px]:grid-cols-[17.5rem_minmax(0,1fr)]">
        <FormNavigation
          data={data}
          entries={entries}
          currentId={currentId ?? ''}
          onOpen={onOpen}
          locale={locale}
        />
        <div className="min-w-0">
          {entries
            .filter(({ form }) => openedIds.has(form.id))
            .map(({ form, progress }) => {
              const next = nextOf(form.id);
              return (
                <FormDetail
                  key={form.id}
                  form={form}
                  progress={progress}
                  hofId={data.hof.id}
                  isReviewer={data.isReviewer}
                  documents={data.documents.filter(
                    (document) => document.area === form.area && !ofInfos.has(document.id),
                  )}
                  hidden={form.id !== currentId}
                  next={
                    next === undefined
                      ? undefined
                      : { title: next.form.title, onOpen: () => onOpen(next.form.id) }
                  }
                  onMoved={() => top.current?.scrollIntoView({ behavior: scrollBehavior() })}
                  locale={locale}
                />
              );
            })}
        </div>
      </div>
    </div>
  );
};
