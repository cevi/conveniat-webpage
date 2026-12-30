'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import type {
  HofGridState,
  HofOverviewForm,
  HofOverviewRow,
} from '@/features/hof-dashboard/api/hof-overview';
import { Panel, StateMark } from '@/features/hof-dashboard/components/dashboard-ui';
import { HOF_ENTRY_STATUS_LABELS, type HofDashboardArea } from '@/features/hof-dashboard/constants';
import { formatCountdown, formatDay, translate } from '@/features/hof-dashboard/texts';
import {
  countByState,
  formToStartWith,
  gridRows,
  handedInCount,
  stateOf,
} from '@/features/hof-dashboard/utils/hof-grid';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Calendar, Download, Lock } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, type RefObject } from 'react';

/** The first column stays while the forms scroll sideways under it. */
const STICKY_COLUMN = 'sticky left-0 z-10 shadow-[1px_0_0] shadow-line';

/** A row's 44px target, which a mouse does not need: on a desktop the rows sit closer. */
const DESKTOP_CELL = '@min-[900px]/dashboard:pointer-fine:h-[36px]';

/** The states in the order of the bar and the counts under it. */
const STATES: HofGridState[] = ['accepted', 'waiting', 'revision', 'missing'];

/**
 * What each state looks like in the bar, after its `StateMark`: full, half, a line, empty. Framed
 * by inset rings, since a border would add to the width of the share.
 */
const SEGMENT_CLASS: Record<HofGridState, string> = {
  accepted: 'bg-conveniat-green',
  waiting:
    'inset-ring-conveniat-green from-conveniat-green bg-linear-to-t from-50% to-white to-50% inset-ring-[1.5px]',
  revision:
    'flex items-center inset-ring-[1.5px] inset-ring-amber-700 before:mx-[3px] before:h-[3px] before:w-full before:bg-amber-700',
  missing: 'inset-ring inset-ring-green-300',
};

const stateLabel = (state: HofGridState, locale: Locale): string => {
  if (state === 'accepted') return HOF_ENTRY_STATUS_LABELS.accepted[locale];
  if (state === 'waiting') return HOF_ENTRY_STATUS_LABELS.submitted[locale];
  if (state === 'revision') return HOF_ENTRY_STATUS_LABELS.revisionRequired[locale];
  return translate('legendMissing', locale);
};

/** Until when the Höfe can hand the form in; overdue only while one of them still owes it. */
const Deadline: React.FC<{ form: HofOverviewForm; owed: boolean; locale: Locale }> = ({
  form,
  owed,
  locale,
}) => {
  const { deadline, daysLeft, closed } = form;
  if (deadline === undefined || daysLeft === undefined) return <></>;
  const date = formatDay(deadline, locale, 'long');
  const due = translate('dueOn', locale, { date });
  const passed = daysLeft < 0;
  const text = ((): string => {
    if (closed) return translate('closedSince', locale, { date });
    return passed && !owed ? due : `${due}, ${formatCountdown(daysLeft, locale)}`;
  })();
  return (
    <p className={cn('mt-1.5 flex gap-2', passed && owed && !closed && 'text-danger-text')}>
      {/* as tall as a line, so it stays beside the first one */}
      <Calendar aria-hidden className="h-[1.4em] w-[16px] shrink-0" />
      {text}
    </p>
  );
};

/**
 * How far the Höfe are with the chosen form, whatever is searched: a bar with a segment for each
 * state, and the counts under it, which are the legend of the table's marks too.
 */
const FormSummary: React.FC<{
  form: HofOverviewForm;
  hoefe: HofOverviewRow[];
  locale: Locale;
}> = ({ form, hoefe, locale }) => {
  const counts = countByState(hoefe, form.id);
  return (
    <div
      // read out as a whole: a count that changed says nothing without its state
      aria-live="polite"
      aria-atomic
      className="px-5 py-4 text-[15px] leading-[1.4] text-green-700 @xl:px-6 @xl:py-5 @xl:text-[17px]"
    >
      <h2 className="font-heading text-heading text-lg leading-tight font-extrabold text-balance wrap-break-word">
        {form.title}
      </h2>
      <Deadline form={form} owed={counts.missing + counts.revision > 0} locale={locale} />
      <div aria-hidden className="mt-3.5 flex h-[12px] gap-[3px]">
        {STATES.filter((state) => counts[state] > 0).map((state) => (
          <span
            key={state}
            className={cn(
              // wide enough to tell its look for a single Hof among many
              'min-w-[14px] basis-0 rounded-[2px] first:rounded-l-[6px] last:rounded-r-[6px]',
              SEGMENT_CLASS[state],
            )}
            style={{ flexGrow: counts[state] }}
          />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-[auto_auto] justify-start gap-x-6 gap-y-1.5 @xl:flex @xl:flex-wrap @xl:gap-x-8">
        {STATES.map((state) => {
          const owed = state === 'missing' && counts.missing > 0;
          return (
            <li key={state} className="flex items-center gap-2">
              <StateMark state={state} />
              <span className={cn(owed && 'font-bold text-green-900')}>
                {stateLabel(state, locale)}{' '}
                <span className={cn('tabular-nums', !owed && 'font-semibold text-green-900')}>
                  {counts[state]}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** Brings the chosen form beside the names, where a phone has it off to the side. */
const useShowColumn = (box: RefObject<HTMLElement | null>, formId: string | undefined): void => {
  useEffect(() => {
    const scroller = box.current;
    if (scroller === null || formId === undefined) return;
    const head = scroller.querySelector(`th[data-form-column="${CSS.escape(formId)}"]`);
    const names = scroller.querySelector('th');
    if (head === null || names === null) return;
    const left = names.getBoundingClientRect().right;
    const column = head.getBoundingClientRect();
    const hidden = column.left < left || column.right > scroller.getBoundingClientRect().right;
    if (hidden) scroller.scrollBy({ left: column.left - left });
  }, [box, formId]);
};

/** Back from a Hof: as far down as the reader was, and with the focus on its row. */
const useReturn = (
  box: RefObject<HTMLElement | null>,
  scrollTop: number,
  openedId: string | undefined,
): void => {
  const onMount = useRef({ scrollTop, openedId });
  useEffect(() => {
    const { scrollTop: top, openedId: id } = onMount.current;
    box.current?.scrollTo({ top });
    if (id === undefined) return;
    box.current
      ?.querySelector<HTMLElement>(`[data-hof="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });
  }, [box]);
};

/** What the grid showed: the form chosen, the search, and how far down. */
export interface GridMemory {
  chosenId: string | undefined;
  search: string;
  scrollTop: number;
  /** The Hof that was opened. */
  openedId: string | undefined;
}

export const NEW_GRID: GridMemory = {
  chosenId: undefined,
  search: '',
  scrollTop: 0,
  openedId: undefined,
};

/**
 * Every Hof against every form, for the reviewers. Choosing a form sums it up above the table and
 * brings the Höfe that still owe it to the top; a name opens the Hof, a mark what it handed in.
 */
export const HofGrid: React.FC<{
  hoefe: HofOverviewRow[];
  forms: HofOverviewForm[];
  onOpen: (hofId: string, form?: { id: string; area: HofDashboardArea }) => void;
  /** Where the reader was, for the way back from a Hof. */
  memory: GridMemory;
  onRemember: (memory: GridMemory) => void;
  locale: Locale;
}> = ({ hoefe, forms, onOpen, memory, onRemember, locale }) => {
  const { chosenId, search, scrollTop, openedId } = memory;
  const box = useRef<HTMLDivElement>(null);
  useReturn(box, scrollTop, openedId);
  const chosen = forms.find((form) => form.id === chosenId) ?? formToStartWith(forms, hoefe);
  const open: typeof onOpen = (hofId, form) => {
    onRemember({ ...memory, scrollTop: box.current?.scrollTop ?? 0, openedId: hofId });
    onOpen(hofId, form);
  };
  const find = (text: string): void => onRemember({ ...memory, search: text });
  useShowColumn(box, chosen?.id);
  const rows = gridRows(hoefe, chosen?.id, search);
  const counted = hoefe.filter((hof) => !hof.excluded);

  if (hoefe.length === 0) {
    return (
      <Panel>
        <p className="text-base text-green-700">{translate('noHoefe', locale)}</p>
      </Panel>
    );
  }
  // in the table's corner, above it on a phone
  const searchBar = (
    <AppSearchBar
      placeholder={translate('searchHof', locale)}
      value={search}
      onChange={(event) => find(event.target.value)}
      onClear={() => find('')}
      className="max-w-72 font-normal"
    />
  );
  const tint = (form: HofOverviewForm): string | false => form.id === chosen?.id && 'bg-tint';

  return (
    <Panel className="max-w-[1280px] min-w-0 overflow-clip p-0 @xl:p-0">
      {chosen !== undefined && <FormSummary form={chosen} hoefe={hoefe} locale={locale} />}
      <div className="border-line border-t px-5 py-4 @xl:px-6 @3xl:hidden">{searchBar}</div>
      {/* isolated, or its sticky head would come up over the page bar */}
      <div
        ref={box}
        className="border-line isolate max-h-[calc(100dvh-var(--app-header-height)-var(--page-bar-height,0px)-2rem)] overflow-auto overscroll-x-contain border-t"
      >
        {/* separate borders: collapsed ones scroll away under a sticky head */}
        <table
          className="w-full min-w-[calc(9.5rem+var(--forms)*44px+44px)] table-fixed border-separate border-spacing-0 text-[15px] @3xl:min-w-[calc(18rem+var(--forms)*44px+44px)]"
          style={{ '--forms': forms.length } as React.CSSProperties}
        >
          <thead>
            <tr>
              <th
                scope="col"
                className="shadow-line sticky top-0 left-0 z-30 w-[9.5rem] bg-white p-3 text-left align-bottom shadow-[1px_1px_0] @xl:pl-6 @3xl:w-[18rem]"
              >
                <span className="sr-only">{translate('hof', locale)}</span>
                <div className="hidden @3xl:block">{searchBar}</div>
              </th>
              {forms.map((form) => (
                <th
                  key={form.id}
                  data-form-column={form.id}
                  scope="col"
                  aria-sort={form.id === chosen?.id ? 'ascending' : undefined}
                  className={cn(
                    'shadow-line sticky top-0 z-20 bg-white p-0 align-bottom shadow-[0_1px_0]',
                    tint(form),
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={form.id === chosen?.id}
                    className={cn(
                      'flex h-[176px] w-full cursor-pointer items-center justify-start px-1 pt-2 pb-3 text-left text-[13px] leading-[16px] hover:text-green-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600',
                      'rotate-180 [writing-mode:vertical-rl]',
                      form.id === chosen?.id
                        ? 'font-semibold text-green-900'
                        : 'font-medium text-green-700',
                    )}
                    onClick={() => onRemember({ ...memory, chosenId: form.id })}
                  >
                    <span className="line-clamp-2 text-balance">{form.title}</span>
                    {form.closed && (
                      <Lock aria-hidden className="mt-1 h-[14px] w-[14px] shrink-0 rotate-180" />
                    )}
                  </button>
                </th>
              ))}
              <th
                scope="col"
                className="shadow-line sticky top-0 z-20 w-[44px] bg-white shadow-[0_1px_0] @3xl:w-[64px]"
              >
                <span className="sr-only">{translate('files', locale)}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((hof) => (
              <tr key={hof.id} className="group">
                <th
                  scope="row"
                  className={cn(
                    STICKY_COLUMN,
                    'border-line border-b bg-white p-0 text-left font-medium group-hover:bg-gray-50',
                  )}
                >
                  <button
                    type="button"
                    data-hof={hof.id}
                    className={cn(
                      'min-h-11 w-full cursor-pointer px-3 py-1.5 text-left leading-[20px] text-green-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 @xl:pl-6 @min-[900px]/dashboard:pointer-fine:min-h-[36px]',
                    )}
                    aria-label={translate('openHof', locale, { hof: hof.name })}
                    onClick={() => open(hof.id)}
                  >
                    {hof.name}
                    {hof.excluded && (
                      <span className="text-green-500"> · {translate('testHof', locale)}</span>
                    )}
                  </button>
                </th>
                {forms.map((form) => {
                  const state = stateOf(hof, form.id);
                  const label = `${hof.name}, ${form.title}: ${stateLabel(state, locale)}`;
                  return (
                    <td
                      key={form.id}
                      className={cn(
                        'border-line border-b p-0 text-center group-hover:bg-gray-50',
                        tint(form),
                      )}
                    >
                      {state === 'missing' ? (
                        <span
                          role="img"
                          aria-label={label}
                          className={cn('flex h-11 items-center justify-center', DESKTOP_CELL)}
                        >
                          <StateMark state={state} />
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={label}
                          title={stateLabel(state, locale)}
                          className={cn(
                            'flex h-11 w-full cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600',
                            DESKTOP_CELL,
                          )}
                          onClick={() => open(hof.id, form)}
                        >
                          <StateMark state={state} />
                        </button>
                      )}
                    </td>
                  );
                })}
                <td className="border-line border-b p-0 group-hover:bg-gray-50">
                  {hof.files > 0 && (
                    <a
                      href={`/api/hof-dashboard/${encodeURIComponent(hof.id)}/files`}
                      download
                      aria-label={translate('downloadFiles', locale, { hof: hof.name })}
                      title={translate('zipFiles', locale, { n: hof.files })}
                      className={cn(
                        'flex h-11 w-full items-center justify-center text-green-700 hover:text-green-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600',
                        DESKTOP_CELL,
                      )}
                    >
                      <Download className="h-4 w-4" aria-hidden />
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          {/* over every Hof, whatever is searched, and in sight while they scroll */}
          <tfoot>
            <tr className="font-semibold text-green-900 tabular-nums">
              <th
                scope="row"
                className="shadow-line sticky bottom-0 left-0 z-30 bg-white px-3 py-2.5 text-left font-semibold shadow-[1px_-1px_0] @xl:pl-6"
              >
                {translate('hoefeCount', locale, { n: counted.length })}
              </th>
              {forms.map((form) => (
                <td
                  key={form.id}
                  className={cn(
                    'shadow-line sticky bottom-0 z-20 bg-white text-center shadow-[0_-1px_0]',
                    tint(form),
                  )}
                >
                  {handedInCount(hoefe, form.id)}
                </td>
              ))}
              <td className="shadow-line sticky bottom-0 z-20 bg-white shadow-[0_-1px_0]" />
            </tr>
          </tfoot>
        </table>
      </div>
      {rows.length === 0 && (
        <p
          role="status"
          className="border-line border-t px-5 py-6 text-base text-green-700 @xl:px-6"
        >
          {translate('noMatchingHof', locale)}
        </p>
      )}
    </Panel>
  );
};
