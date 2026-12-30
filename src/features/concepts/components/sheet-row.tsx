import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const EDGE_CLASS_NAMES = {
  top: 'sm:rounded-t-[14px] sm:border-t',
  bottom: 'sm:rounded-b-[14px] sm:border-b',
} as const;

/**
 * A row of the page: a piece of the white sheet, which is the concept, and beside it on the grey
 * ground what readers wrote about it. The pieces join up to one sheet; on a phone the notes lie
 * between them.
 */
export const SheetRow: React.FC<{
  children?: React.ReactNode;
  notes?: React.ReactNode;
  edge?: keyof typeof EDGE_CLASS_NAMES;
}> = ({ children, notes, edge }) => (
  <div className="sm:grid sm:grid-cols-[minmax(0,1fr)_205px] sm:gap-x-[12px] lg:grid-cols-[minmax(0,1fr)_270px] lg:gap-x-[20px]">
    <div
      className={cn(
        'min-w-0 border-[#d5dcd8] bg-white px-[16px] py-[13px] sm:border-x sm:px-[22px] lg:px-[36px]',
        // the space between two topics ends the first one, so a link to the next stops at its title
        edge !== 'bottom' && 'pb-[27px] sm:pb-[43px]',
        edge !== undefined && EDGE_CLASS_NAMES[edge],
      )}
    >
      {children}
    </div>
    <div className="relative px-[16px] sm:px-0">{notes}</div>
  </div>
);
