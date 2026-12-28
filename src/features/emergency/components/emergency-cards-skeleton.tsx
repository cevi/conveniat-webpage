import { Card } from '@/components/ui/card';
import { EMERGENCY_ROW_CLASS } from '@/features/emergency/components/emergency-row';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** A card of rows while its content loads, in the height of the rows it loads into. */
export const EmergencyRowsSkeleton: React.FC<{ rows: number }> = ({ rows }) => (
  <Card>
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className={cn(EMERGENCY_ROW_CLASS, 'min-h-[62px] gap-3 px-3.5 py-2.5')}>
        <div className="bg-quiet h-[38px] w-[38px] shrink-0 animate-pulse rounded-[10px]" />
        <div className="flex-1 space-y-1.5">
          <div className="bg-chip h-4 w-1/3 animate-pulse rounded" />
          <div className="bg-quiet h-3 w-1/2 animate-pulse rounded" />
        </div>
      </div>
    ))}
  </Card>
);

/** The heading of a section while its words are not there yet. */
export const EmergencyLabelSkeleton: React.FC = () => (
  <div className="bg-chip h-4 w-24 animate-pulse rounded" />
);

/**
 * The emergency cards while they load: the route's loading screen and the page itself show the
 * same, so nothing jumps.
 */
export const EmergencyCardsSkeleton: React.FC = () => (
  <div aria-hidden="true">
    <EmergencyRowsSkeleton rows={2} />
    {[2, 3].map((rows) => (
      <div key={rows} className="mt-6 space-y-2">
        <EmergencyLabelSkeleton />
        <EmergencyRowsSkeleton rows={rows} />
      </div>
    ))}
  </div>
);
