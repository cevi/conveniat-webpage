'use client';

import type { TableSort } from '@/features/hof-dashboard/hooks/use-table-sort';
import { cn } from '@/utils/tailwindcss-override';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type React from 'react';

/**
 * A column head that sorts its table: the whole label is the button, the arrow shows the
 * direction, and a column that could sort shows a faint double arrow under a mouse. `aria-sort` tells a
 * screen reader which column the table is sorted by.
 */
export const SortableHeader = <Key extends string>({
  sortKey,
  sort,
  onSort,
  align = 'left',
  className,
  rowSpan,
  children,
}: {
  sortKey: Key;
  sort: TableSort<Key> | undefined;
  onSort: (key: Key) => void;
  align?: 'left' | 'right';
  className?: string | undefined;
  rowSpan?: number | undefined;
  children: React.ReactNode;
}): React.ReactNode => {
  const active = sort?.key === sortKey;
  let Icon = ArrowUpDown;
  if (active) Icon = sort.direction === 'ascending' ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      rowSpan={rowSpan}
      aria-sort={active ? sort.direction : undefined}
      className={cn('px-0 py-0 align-bottom', className)}
    >
      <button
        type="button"
        className={cn(
          // a button drops the case and spacing of the head it sits in; it keeps them here.
          // A mouse needs no 44px target, so on a desktop the head is as low as its rows.
          'group flex min-h-11 w-full cursor-pointer items-end gap-1 px-3 py-3 [letter-spacing:inherit] [text-transform:inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 @min-[900px]/dashboard:pointer-fine:min-h-[32px] @min-[900px]/dashboard:pointer-fine:py-[8px]',
          align === 'right' ? 'justify-end text-right' : 'justify-start text-left',
        )}
        onClick={() => onSort(sortKey)}
      >
        <span className={cn(align === 'right' && 'order-last')}>{children}</span>
        <Icon
          aria-hidden
          className={cn(
            'mb-px h-3.5 w-3.5 shrink-0',
            active
              ? 'text-green-900'
              : 'text-green-500 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-fine:opacity-0',
          )}
        />
      </button>
    </th>
  );
};
