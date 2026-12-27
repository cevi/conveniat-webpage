'use client';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Card } from '@/components/ui/card';
import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import type {
  MaterialOrderForm,
  MaterialOrderItem,
} from '@/features/hof-dashboard/api/material-orders';
import type { MaterialExportSheet } from '@/features/hof-dashboard/api/material-orders-export';
import { ListSkeleton } from '@/features/hof-dashboard/components/dashboard-skeleton';
import {
  LABEL_CLASS,
  Panel,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  SectionHeading,
} from '@/features/hof-dashboard/components/dashboard-ui';
import { MaterialOrderReview } from '@/features/hof-dashboard/components/material-order-review';
import { RetryMessage } from '@/features/hof-dashboard/components/retry-message';
import { SortableHeader } from '@/features/hof-dashboard/components/sortable-header';
import { useMaterialExport } from '@/features/hof-dashboard/hooks/use-material-export';
import { sortRows, useTableSort } from '@/features/hof-dashboard/hooks/use-table-sort';
import {
  formatCountdown,
  formatDateTime,
  formatDay,
  formatNumber,
  translate,
  type TextKey,
} from '@/features/hof-dashboard/texts';
import { shortTitles } from '@/features/hof-dashboard/utils/short-titles';
import { daysUntil } from '@/features/hof-dashboard/utils/submission-progress';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronDown, Download, FileSpreadsheet } from 'lucide-react';
import type React from 'react';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';

import { useQuery } from '@tanstack/react-query';

type View = 'total' | 'perHof';

const SHEET_LABELS: Record<MaterialExportSheet, TextKey> = {
  total: 'viewTotal',
  perHof: 'viewPerHof',
  remarks: 'remarks',
  versions: 'sheetVersions',
};

/** A choice of a few, as the app's segmented control. */
const Segmented = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}): React.ReactNode => (
  <div role="group" aria-label={label} className={cn(segmentedTrackClassName, 'inline-flex')}>
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-pressed={option.value === value}
        className={cn(
          segmentClassName(option.value === value),
          'px-3 text-sm font-semibold whitespace-nowrap @min-[640px]/dashboard:px-4',
        )}
        onClick={() => onChange(option.value)}
      >
        {option.label}
      </button>
    ))}
  </div>
);

/** The materials by the form's sections, in its order. */
const bySection = (
  items: readonly MaterialOrderItem[],
): { section: string | undefined; items: MaterialOrderItem[] }[] => {
  const sections: { section: string | undefined; items: MaterialOrderItem[] }[] = [];
  for (const item of items) {
    const last = sections.at(-1);
    if (last !== undefined && last.section === item.section) last.items.push(item);
    else sections.push({ section: item.section, items: [item] });
  }
  return sections;
};

/** The Höfe that ordered a material and how much, the largest first. */
const ordersOf = (
  form: MaterialOrderForm,
  itemId: string,
): { hofId: string; hofName: string; quantity: number }[] =>
  form.hoefe
    .map((hof) => ({
      hofId: hof.hofId,
      hofName: hof.hofName,
      quantity: hof.quantities[itemId] ?? 0,
    }))
    .filter((order) => order.quantity > 0)
    .toSorted((a, b) => b.quantity - a.quantity);

/** Every Hof's quantity of one material as bars, so an outlier stands out. */
const HofBars: React.FC<{
  orders: { hofId: string; hofName: string; quantity: number }[];
  onOpen: (hofId: string) => void;
  locale: Locale;
}> = ({ orders, onOpen, locale }) => {
  const largest = orders[0]?.quantity ?? 0;
  return (
    <ul className="space-y-1.5">
      {orders.map((order) => (
        <li
          key={order.hofId}
          className="grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-3 @min-[640px]/dashboard:grid-cols-[minmax(8rem,16rem)_minmax(0,1fr)_4rem]"
        >
          <button
            type="button"
            data-order={order.hofId}
            className="min-h-11 cursor-pointer truncate text-left text-sm text-green-900 hover:underline @min-[900px]/dashboard:pointer-fine:min-h-[28px] @min-[900px]/dashboard:pointer-fine:text-[14px]"
            aria-label={translate('openOrder', locale, { hof: order.hofName })}
            onClick={() => onOpen(order.hofId)}
          >
            {order.hofName}
          </button>
          <span
            aria-hidden
            className="bg-quiet hidden h-2.5 overflow-hidden rounded-full @min-[640px]/dashboard:block"
          >
            <span
              className="bg-conveniat-green block h-full rounded-full"
              style={{ width: `${(order.quantity / largest) * 100}%` }}
            />
          </span>
          <span className="text-right text-sm font-semibold text-green-900 tabular-nums @min-[900px]/dashboard:pointer-fine:text-[14px]">
            {formatNumber(order.quantity, locale)}
          </span>
        </li>
      ))}
    </ul>
  );
};

/** A row's 44px target, which a mouse does not need: on a desktop the rows sit closer. */
const DESKTOP_ROW = '@min-[900px]/dashboard:pointer-fine:min-h-[32px]';

/** The line under a sticky header, so rows scrolling under it stay apart from it. */
const STICKY_HEAD = 'sticky z-20 bg-page shadow-[0_1px_0] shadow-line';

/** The line beside a sticky first column, for rows scrolled sideways under it. */
const STICKY_COLUMN = 'sticky left-0 z-10 shadow-[1px_0_0] shadow-line';

/** A column a phone has no room for; what it says is in the row's details too. */
const WIDE_COLUMN = 'hidden @min-[640px]/dashboard:table-cell';

type TotalColumn = 'material' | 'total' | 'hoefe' | 'largest';

/** One material with what the Höfe ordered of it. */
interface MaterialTotal {
  item: MaterialOrderItem;
  orders: { hofId: string; hofName: string; quantity: number }[];
  total: number;
}

const totalValue = (row: MaterialTotal, column: TotalColumn): number | string => {
  if (column === 'material') return row.item.name;
  if (column === 'total') return row.total;
  if (column === 'hoefe') return row.orders.length;
  return row.orders[0]?.quantity ?? 0;
};

/**
 * How much of each material the Ressort has to get, and from whom how much. In the form's order
 * by its sections, or sorted by any column, then as one list.
 */
const TotalTable: React.FC<{
  form: MaterialOrderForm;
  onOpen: (hofId: string) => void;
  locale: Locale;
}> = ({ form, onOpen, locale }) => {
  const [expanded, setExpanded] = useState<string>();
  const { sort, toggle } = useTableSort<TotalColumn>();
  const totals = (items: readonly MaterialOrderItem[]): MaterialTotal[] =>
    items.map((item) => {
      const orders = ordersOf(form, item.id);
      return { item, orders, total: orders.reduce((sum, order) => sum + order.quantity, 0) };
    });
  // sorted, the sections would split what is compared, so the list is one
  const groups =
    sort === undefined
      ? bySection(form.items).map(({ section, items }) => ({ section, rows: totals(items) }))
      : [{ section: undefined, rows: sortRows(totals(form.items), sort, totalValue, locale) }];
  const head = (column: TotalColumn, label: TextKey, className?: string): React.ReactNode => (
    <SortableHeader
      sortKey={column}
      sort={sort}
      onSort={toggle}
      align={column === 'material' ? 'left' : 'right'}
      className={className}
    >
      {translate(label, locale)}
    </SortableHeader>
  );

  return (
    // a mouse needs no 44px target, so on a desktop the rows sit closer and more fit on a screen
    <table className="w-full text-base @min-[900px]/dashboard:pointer-fine:text-[15px]">
      {/* stays under the site's header while the list scrolls */}
      <thead
        className={cn(
          STICKY_HEAD,
          // below the dashboard's breadcrumbs, which stick under the header too
          'top-[calc(var(--app-header-height)+var(--offline-banner-height,0px)+var(--page-bar-height,0px))]',
        )}
      >
        <tr className={LABEL_CLASS}>
          {head('material', 'material', 'pl-2 @xl:pl-3')}
          {head('total', 'xlsxTotal', 'pr-2 @min-[640px]/dashboard:pr-0')}
          {head('hoefe', 'xlsxHoefe', WIDE_COLUMN)}
          {head('largest', 'largestOrder', cn(WIDE_COLUMN, 'pr-2 @xl:pr-3'))}
        </tr>
      </thead>
      {groups.map(({ section, rows }, index) => (
        <tbody key={section ?? `section-${index}`} className="divide-line divide-y">
          {section !== undefined && (
            <tr>
              <th
                scope="colgroup"
                colSpan={4}
                className={cn(
                  LABEL_CLASS,
                  'border-line border-t px-5 pt-5 pb-2 text-left @xl:px-6 @min-[900px]/dashboard:pointer-fine:pt-[16px] @min-[900px]/dashboard:pointer-fine:pb-[6px]',
                )}
              >
                {section}
              </th>
            </tr>
          )}
          {rows.map(({ item, orders, total }) => {
            const open = expanded === item.id;
            return [
              <tr key={item.id} className={cn(open && 'bg-gray-50')}>
                <th
                  scope="row"
                  className="px-5 py-1 text-left font-normal @xl:px-6 @min-[900px]/dashboard:pointer-fine:py-0"
                >
                  {orders.length === 0 ? (
                    <span
                      className={cn('flex min-h-11 items-center pl-6 text-green-700', DESKTOP_ROW)}
                    >
                      {item.name}
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-label={translate('showHoefeOf', locale, { material: item.name })}
                      className={cn(
                        'flex min-h-11 w-full cursor-pointer items-center gap-2 text-left text-green-900',
                        DESKTOP_ROW,
                      )}
                      onClick={() => setExpanded(open ? undefined : item.id)}
                    >
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          'h-4 w-4 shrink-0 text-green-500 transition',
                          open && 'rotate-180',
                        )}
                      />
                      {item.name}
                    </button>
                  )}
                </th>
                <td
                  className={cn(
                    'px-5 text-right font-semibold tabular-nums @min-[640px]/dashboard:px-3',
                    total === 0 ? 'text-gray-400' : 'text-green-900',
                  )}
                >
                  {formatNumber(total, locale)}
                </td>
                <td className={cn(WIDE_COLUMN, 'px-3 text-right text-green-800 tabular-nums')}>
                  {orders.length}
                </td>
                <td
                  className={cn(
                    WIDE_COLUMN,
                    'px-5 text-right text-green-800 tabular-nums @xl:px-6',
                  )}
                >
                  {orders[0] === undefined ? '–' : formatNumber(orders[0].quantity, locale)}
                </td>
              </tr>,
              open && (
                <tr key={`${item.id}-bars`} className="bg-gray-50">
                  <td colSpan={4} className="px-5 pt-1 pb-4 @xl:px-6">
                    <HofBars orders={orders} onOpen={onOpen} locale={locale} />
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      ))}
    </table>
  );
};

/** The Hof's name, or one material's quantity, to sort the Höfe by. */
type PerHofColumn = 'hof' | `item:${string}`;

/**
 * What each Hof that ordered gets at the handout: one row per Hof, one column per material, sortable by the
 * Hof or by any material. Scrolls in a box of its own, both ways, with the materials on top and
 * the Höfe on the left staying in place.
 */
const PerHofTable: React.FC<{
  form: MaterialOrderForm;
  onOpen: (hofId: string) => void;
  locale: Locale;
}> = ({ form, onOpen, locale }) => {
  const { sort, toggle } = useTableSort<PerHofColumn>();
  const sections = bySection(form.items);
  // the first materials often have none, and a row for one heading is a row of nothing
  const hasSections = sections.length > 1 || sections[0]?.section !== undefined;
  const hoefe = sortRows(
    form.hoefe.filter((hof) => hof.orderedAt !== undefined),
    sort,
    (hof, column) => (column === 'hof' ? hof.hofName : (hof.quantities[column.slice(5)] ?? 0)),
    locale,
  );
  const hofHead = (
    <SortableHeader
      sortKey="hof"
      sort={sort}
      onSort={toggle}
      rowSpan={hasSections ? 2 : 1}
      className={cn(STICKY_COLUMN, 'bg-page @xl:pl-2', LABEL_CLASS)}
    >
      {translate('hof', locale)}
    </SortableHeader>
  );
  return (
    // as tall as the window under the site's header, so its own header can stay in place
    <div className="isolate max-h-[calc(100dvh-var(--app-header-height)-var(--page-bar-height,0px)-2rem)] overflow-auto overscroll-x-contain">
      <table className="w-max min-w-full text-sm @min-[900px]/dashboard:pointer-fine:text-[14px]">
        <thead className={cn(STICKY_HEAD, 'top-0')}>
          {hasSections && (
            <tr className={LABEL_CLASS}>
              {hofHead}
              {sections.map(({ section, items }, index) => (
                <th
                  key={section ?? `section-${index}`}
                  scope="colgroup"
                  colSpan={items.length}
                  className="border-line border-l px-3 pt-3 text-left"
                >
                  {section}
                </th>
              ))}
            </tr>
          )}
          <tr>
            {!hasSections && hofHead}
            {form.items.map((item) => (
              <SortableHeader
                key={item.id}
                sortKey={`item:${item.id}`}
                sort={sort}
                onSort={toggle}
                align="right"
                className="max-w-32 min-w-20 text-xs font-semibold [overflow-wrap:anywhere] hyphens-auto text-green-800 @min-[900px]/dashboard:pointer-fine:text-[12px]"
              >
                {item.name}
              </SortableHeader>
            ))}
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {hoefe.map((hof) => (
            <tr key={hof.hofId} className="group">
              <th
                scope="row"
                className={cn(
                  STICKY_COLUMN,
                  'bg-white px-3 py-1 text-left font-normal group-hover:bg-gray-50 @xl:px-5 @min-[900px]/dashboard:pointer-fine:py-0',
                )}
              >
                <button
                  type="button"
                  data-order={hof.hofId}
                  className={cn(
                    'flex min-h-11 max-w-[9.5rem] cursor-pointer items-center gap-2 text-left text-green-900 hover:underline @3xl:max-w-60',
                    DESKTOP_ROW,
                  )}
                  aria-label={translate('openOrder', locale, { hof: hof.hofName })}
                  onClick={() => onOpen(hof.hofId)}
                >
                  {hof.hofName}
                </button>
              </th>
              {form.items.map((item) => {
                const quantity = hof.quantities[item.id] ?? 0;
                return (
                  <td
                    key={item.id}
                    className={cn(
                      'px-3 text-right tabular-nums group-hover:bg-gray-50',
                      quantity === 0 ? 'text-gray-300' : 'text-green-900',
                    )}
                  >
                    {quantity === 0 ? '–' : formatNumber(quantity, locale)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {/* the totals stay at the foot, whatever the sort, and in sight while the Höfe scroll */}
        <tfoot className="shadow-line sticky bottom-0 z-20 bg-white shadow-[0_-1px_0]">
          <tr className="font-semibold">
            <th
              scope="row"
              className={cn(
                STICKY_COLUMN,
                'bg-white px-3 py-3 text-left text-green-900 @xl:px-5 @min-[900px]/dashboard:pointer-fine:py-[8px]',
              )}
            >
              {translate('xlsxTotal', locale)}
            </th>
            {form.items.map((item) => (
              <td
                key={item.id}
                className="px-3 py-3 text-right text-green-900 tabular-nums @min-[900px]/dashboard:pointer-fine:py-[8px]"
              >
                {formatNumber(
                  form.hoefe.reduce((sum, hof) => sum + (hof.quantities[item.id] ?? 0), 0),
                  locale,
                )}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

/**
 * What the export holds, both forms or the one shown, and which sheets: a popup under its button
 * on a desktop, a sheet from the bottom on a phone.
 */
const ExportSheet: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that opens it, which a desktop shows it under. */
  anchor: React.RefObject<HTMLButtonElement | null>;
  forms: readonly MaterialOrderForm[];
  current: MaterialOrderForm;
  locale: Locale;
}> = ({ open, onOpenChange, anchor, forms, current, locale }) => {
  const { download, pending } = useMaterialExport(locale);
  const [onlyCurrent, setOnlyCurrent] = useState(false);
  const [sheets, setSheets] = useState<Set<MaterialExportSheet>>(
    () => new Set(['total', 'perHof', 'remarks']),
  );
  const formsLabelId = useId();
  const sheetsLabelId = useId();
  const toggle = (sheet: MaterialExportSheet): void =>
    setSheets((chosen) => {
      const next = new Set(chosen);
      if (next.has(sheet)) next.delete(sheet);
      else next.add(sheet);
      return next;
    });

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      anchor={anchor}
      title={translate('excelExport', locale)}
      footer={
        <div className="space-y-2">
          <button
            type="button"
            className={cn(PRIMARY_BUTTON_CLASS, 'w-full')}
            disabled={pending || sheets.size === 0}
            onClick={() =>
              void download(onlyCurrent ? [current.id] : forms.map((form) => form.id), [
                ...sheets,
              ]).then(() => onOpenChange(false))
            }
          >
            <Download aria-hidden />
            {translate(pending ? 'exporting' : 'download', locale)}
          </button>
          <p className="text-sm text-pretty text-green-700">
            {translate(sheets.size === 0 ? 'exportNoSheet' : 'exportHint', locale)}
          </p>
        </div>
      }
    >
      {/* side by side in a desktop's popup, one under the other on a phone */}
      <div className="grid gap-5 sm:grid-cols-2">
        {forms.length > 1 && (
          <fieldset aria-labelledby={formsLabelId} className="space-y-2">
            <legend id={formsLabelId} className="text-sm font-semibold text-green-900">
              {translate('exportForms', locale)}
            </legend>
            {[false, true].map((only) => (
              <label key={String(only)} className="flex min-h-11 items-center gap-3 text-base">
                <input
                  type="radio"
                  name={formsLabelId}
                  checked={onlyCurrent === only}
                  onChange={() => setOnlyCurrent(only)}
                  className="accent-conveniat-green h-4 w-4 shrink-0"
                />
                {only
                  ? translate('exportCurrentForm', locale, { form: current.title })
                  : translate('exportAllForms', locale)}
              </label>
            ))}
          </fieldset>
        )}
        <fieldset aria-labelledby={sheetsLabelId} className="space-y-2">
          <legend id={sheetsLabelId} className="text-sm font-semibold text-green-900">
            {translate('exportSheets', locale)}
          </legend>
          {(Object.keys(SHEET_LABELS) as MaterialExportSheet[]).map((sheet) => (
            <label key={sheet} className="flex min-h-11 items-center gap-3 text-base">
              <input
                type="checkbox"
                checked={sheets.has(sheet)}
                onChange={() => toggle(sheet)}
                className="accent-conveniat-green h-4 w-4 shrink-0"
              />
              {translate(SHEET_LABELS[sheet], locale)}
            </label>
          ))}
        </fieldset>
      </div>
    </BottomSheet>
  );
};

/** A Hof's name that opens its order. */
const HofLink: React.FC<{
  hof: { hofId: string; hofName: string };
  onOpen: () => void;
  locale: Locale;
}> = ({ hof: { hofId, hofName: name }, onOpen, locale }) => (
  <button
    type="button"
    data-order={hofId}
    className="min-h-11 cursor-pointer text-left font-semibold text-green-900 underline-offset-2 hover:underline @min-[900px]/dashboard:pointer-fine:min-h-0"
    aria-label={translate('openOrder', locale, { hof: name })}
    onClick={onOpen}
  >
    {name}
  </button>
);

/** A part under the table, its heading over its card. */
const Section: React.FC<{ title: string; detail?: string; children: React.ReactNode }> = ({
  title,
  detail,
  children,
}) => (
  <section className="space-y-2">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
      <SectionHeading>{title}</SectionHeading>
      {detail !== undefined && <span className="text-sm text-green-700">{detail}</span>}
    </div>
    <Card as="ul" divided>
      {children}
    </Card>
  </section>
);

/** What changed since the export, what the Höfe remarked, and who has not ordered. */
const Below: React.FC<{
  form: MaterialOrderForm;
  onOpen: (hofId: string) => void;
  locale: Locale;
}> = ({ form, onOpen, locale }) => {
  const missing = form.hoefe.filter((hof) => hof.orderedAt === undefined);
  const changed =
    form.exportedAt === undefined
      ? []
      : form.hoefe
          .filter((hof) => hof.changedSinceExport)
          .toSorted((a, b) => (b.orderedAt ?? '').localeCompare(a.orderedAt ?? ''));
  const remarks = form.hoefe.flatMap((hof) => {
    const counted = form.mode === 'entries' ? hof.versions : hof.versions.slice(0, 1);
    const all = counted.flatMap((version) => version.remarks);
    return all.length === 0 ? [] : [{ hof, remarks: all }];
  });

  return (
    <div className="max-w-3xl space-y-6">
      {form.exportedAt !== undefined && (
        <Section
          title={translate('changedSinceExport', locale)}
          detail={formatDateTime(form.exportedAt, locale)}
        >
          {changed.length === 0 && (
            <li className="px-5 py-3 text-base text-green-700">
              {translate('nothingChanged', locale)}
            </li>
          )}
          {changed.map((hof) => (
            <li key={hof.hofId} className="flex items-baseline justify-between gap-3 px-5 py-3">
              <HofLink hof={hof} onOpen={() => onOpen(hof.hofId)} locale={locale} />
              <span className="shrink-0 text-sm text-green-700 tabular-nums">
                {formatDay(hof.orderedAt ?? '', locale, 'long')}
              </span>
            </li>
          ))}
        </Section>
      )}
      {remarks.length > 0 && (
        <Section title={translate('remarks', locale)}>
          {remarks.map(({ hof, remarks: ofHof }) => (
            <li key={hof.hofId} className="space-y-1 px-5 py-3">
              <HofLink hof={hof} onOpen={() => onOpen(hof.hofId)} locale={locale} />
              {ofHof.map((remark, index) => (
                <p key={index} className="text-base whitespace-pre-line text-green-800">
                  <span className="text-green-700">{remark.label}: </span>
                  {remark.text}
                </p>
              ))}
            </li>
          ))}
        </Section>
      )}
      {missing.length > 0 && (
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-base font-semibold text-green-900 focus-visible:outline-2 focus-visible:outline-green-600">
            <ChevronDown aria-hidden className="h-4 w-4 transition group-open:rotate-180" />
            {translate('notOrderedCount', locale, { n: missing.length })}
          </summary>
          <ul className="gap-x-6 pt-1 text-base text-green-800 @3xl:columns-2">
            {missing.map((hof) => (
              <li key={hof.hofId} className="break-inside-avoid py-1">
                {hof.hofName}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};

/** How many ordered, and until when the others can. */
const OrderedLine: React.FC<{ form: MaterialOrderForm; locale: Locale }> = ({ form, locale }) => {
  const ordered = form.hoefe.filter((hof) => hof.orderedAt !== undefined).length;
  const daysLeft = form.deadline === undefined ? undefined : daysUntil(form.deadline, new Date());
  return (
    <p className="text-base text-green-900">
      {translate('orderedCount', locale, { n: ordered, total: form.hoefe.length })}
      {form.deadline !== undefined && daysLeft !== undefined && (
        <span className="text-green-700">
          {' · '}
          {translate('dueOn', locale, { date: formatDay(form.deadline, locale, 'long') })}
          {daysLeft >= 0 && ` · ${formatCountdown(daysLeft, locale)}`}
        </span>
      )}
    </p>
  );
};

/** The form and view the Ressort looked at, for the way back from a Hof. */
export interface MaterialMemory {
  formId: string | undefined;
  view: View;
}

export const NEW_MATERIAL: MaterialMemory = { formId: undefined, view: 'total' };

/** Takes an order out of the address that no form or Hof stands for. */
const useDropUnknown = (unknown: boolean, onUnknown: () => void): void => {
  useEffect(() => {
    if (unknown) onUnknown();
  }, [unknown, onUnknown]);
};

/** Back on the list moves the focus to the Hof whose order was open. */
const useFocusOrdered = (
  list: RefObject<HTMLElement | null>,
  openHofId: string | undefined,
): void => {
  const left = useRef<string>(undefined);
  useEffect(() => {
    if (openHofId === undefined && left.current !== undefined) {
      list.current
        ?.querySelector<HTMLElement>(`[data-order="${CSS.escape(left.current)}"]`)
        ?.focus();
    }
    left.current = openHofId;
  }, [list, openHofId]);
};

/**
 * The material orders of every Hof, for the Ressort: per form either how much of each material
 * is needed, with every Hof's share behind a row, or what each Hof gets, with the Excel export
 * above it and what changed since the last one, the Höfe's remarks and who has not ordered
 * below. Only what counts is added up: the newest version of each Hof's order. A Hof opens its
 * order for review.
 */
export const MaterialOrdersView: React.FC<{
  /** The order the address names. */
  order: { formId: string; hofId: string } | undefined;
  onOrder: (order?: { formId: string; hofId: string }) => void;
  /** The order the address names is none. */
  onUnknownOrder: () => void;
  onOpenHof: (hofId: string, formId: string) => void;
  memory: MaterialMemory;
  onRemember: (memory: MaterialMemory) => void;
  drafts: Readonly<Record<string, string>>;
  onDraft: (submissionId: string, text: string) => void;
  locale: Locale;
}> = ({
  order,
  onOrder,
  onUnknownOrder,
  onOpenHof,
  memory,
  onRemember,
  drafts,
  onDraft,
  locale,
}) => {
  const trpc = useTRPC();
  const orders = useQuery(
    trpc.hofDashboard.getMaterialOrderList.queryOptions(undefined, {
      staleTime: 30_000,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
      meta: { persist: false },
    }),
  );
  const [exportOpen, setExportOpen] = useState(false);
  const exportButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const forms = orders.data ?? [];
  const orderForm = order && forms.find(({ id }) => id === order.formId);
  const reviewed = orderForm?.hoefe.find(({ hofId }) => hofId === order?.hofId);
  useDropUnknown(
    order !== undefined && orders.data !== undefined && reviewed === undefined,
    onUnknownOrder,
  );
  useFocusOrdered(list, reviewed?.hofId);

  if (orders.isLoading) return <ListSkeleton locale={locale} />;
  if (orders.data === undefined) {
    return <RetryMessage locale={locale} onRetry={() => void orders.refetch()} />;
  }
  const form = forms.find(({ id }) => id === memory.formId) ?? forms[0];
  if (form === undefined) {
    return (
      <Panel>
        <p className="text-base text-green-700">{translate('noMaterialForms', locale)}</p>
      </Panel>
    );
  }

  const { view } = memory;
  const titles = shortTitles(forms.map((candidate) => candidate.title));
  const open = (hofId: string): void => onOrder({ formId: form.id, hofId });
  const ordered = form.hoefe.some((hof) => hof.orderedAt !== undefined);

  return (
    <>
      {orderForm !== undefined && reviewed !== undefined && (
        <MaterialOrderReview
          key={`${orderForm.id}-${reviewed.hofId}`}
          form={orderForm}
          hof={reviewed}
          drafts={drafts}
          onDraft={onDraft}
          onBack={() => onOrder()}
          onOpenInDashboard={() => onOpenHof(reviewed.hofId, orderForm.id)}
          locale={locale}
        />
      )}
      {/* stays as it was left while an order is open */}
      <div ref={list} hidden={reviewed !== undefined} className="space-y-6">
        <Panel className="max-w-[1280px] min-w-0 overflow-clip p-0 @xl:p-0">
          <div className="space-y-3 px-5 py-4 @xl:px-6">
            <div className="flex items-center justify-between gap-3 @min-[640px]/dashboard:flex-wrap">
              {forms.length > 1 ? (
                <Segmented
                  label={translate('orderForm', locale)}
                  value={form.id}
                  onChange={(formId) => onRemember({ ...memory, formId })}
                  options={forms.map((candidate, index) => ({
                    value: candidate.id,
                    label: titles[index] ?? candidate.title,
                  }))}
                />
              ) : (
                <SectionHeading>{form.title}</SectionHeading>
              )}
              <button
                type="button"
                ref={exportButton}
                aria-haspopup="dialog"
                aria-expanded={exportOpen}
                title={translate('excelExport', locale)}
                className={cn(
                  SECONDARY_BUTTON_CLASS,
                  'px-3 text-sm sm:text-sm @min-[640px]/dashboard:px-4',
                )}
                onClick={() => setExportOpen(true)}
              >
                <FileSpreadsheet aria-hidden />
                {/* an icon where the choice of the form needs the room */}
                <span className="sr-only @min-[640px]/dashboard:not-sr-only">
                  {translate('excelExport', locale)}
                </span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <OrderedLine form={form} locale={locale} />
              {ordered && (
                <Segmented
                  label={translate('viewLabel', locale)}
                  value={view}
                  onChange={(next) => onRemember({ ...memory, view: next })}
                  options={(['total', 'perHof'] as const).map((candidate) => ({
                    value: candidate,
                    label: translate(SHEET_LABELS[candidate], locale),
                  }))}
                />
              )}
            </div>
          </div>
          {ordered && (
            <div className="border-line border-t">
              {view === 'total' ? (
                <TotalTable key={form.id} form={form} onOpen={open} locale={locale} />
              ) : (
                <PerHofTable key={form.id} form={form} onOpen={open} locale={locale} />
              )}
            </div>
          )}
        </Panel>
        {ordered && <Below form={form} onOpen={open} locale={locale} />}

        <ExportSheet
          open={exportOpen}
          onOpenChange={setExportOpen}
          anchor={exportButton}
          forms={forms}
          current={form}
          locale={locale}
        />
      </div>
    </>
  );
};
