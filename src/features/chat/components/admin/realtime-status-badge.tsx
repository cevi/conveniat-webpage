import {
  realtimeStatusDescriptions,
  realtimeStatusLabels,
} from '@/features/chat/components/admin/realtime-status-texts';
import type { RealtimeConnectionStatus } from '@/features/chat/utils/realtime-connection';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import React from 'react';

const lastSignalLabel: StaticTranslationString = {
  de: 'Letztes Signal vor',
  en: 'Last signal',
  fr: 'Dernier signal il y a',
};

const secondsSuffix: StaticTranslationString = { de: 's', en: 's ago', fr: 's' };

/** How often the age shown in the tooltip is recomputed. */
const AGE_REFRESH_INTERVAL_MS = 5000;

const dotClasses: Record<RealtimeConnectionStatus, string> = {
  live: 'bg-[#16a34a] animate-pulse',
  connecting: 'bg-(--theme-warning-500)',
  offline: 'bg-white',
};

const badgeClasses: Record<RealtimeConnectionStatus, string> = {
  live: 'bg-transparent text-(--theme-elevation-800)',
  connecting: 'bg-(--theme-warning-150) text-(--theme-warning-800)',
  // the same red in both themes, since this is the state nobody may overlook
  offline: 'bg-danger text-white',
};

interface RealtimeStatusBadgeProperties {
  status: RealtimeConnectionStatus;
  lastSignalAt: number | undefined;
  onReconnect: () => void;
  locale: Locale;
}

/**
 * Shows whether the panel is actually receiving live updates.
 *
 * Without it a dead stream is indistinguishable from a quiet one - the list simply
 * stops changing - and the operator has no reason to suspect that the alerts they
 * see are stale. Clicking reconnects and refetches.
 */
export const RealtimeStatusBadge: React.FC<RealtimeStatusBadgeProperties> = ({
  status,
  lastSignalAt,
  onReconnect,
  locale,
}) => {
  // Ticks the "last signal" age forward without reading the clock during render.
  const [now, setNow] = React.useState<number>();
  React.useEffect(() => {
    const update = (): void => setNow(Date.now());
    update();
    const timer = setInterval(update, AGE_REFRESH_INTERVAL_MS);
    return (): void => clearInterval(timer);
  }, [lastSignalAt]);

  const secondsSinceSignal =
    lastSignalAt === undefined || now === undefined
      ? undefined
      : Math.max(0, Math.round((now - lastSignalAt) / 1000));

  const title =
    secondsSinceSignal === undefined
      ? realtimeStatusDescriptions[status][locale]
      : `${realtimeStatusDescriptions[status][locale]} (${lastSignalLabel[locale]} ${secondsSinceSignal}${secondsSuffix[locale]})`;

  return (
    <button
      type="button"
      onClick={onReconnect}
      title={title}
      aria-live="polite"
      className={cn(
        'flex min-h-[28px] cursor-pointer items-center gap-[6px] rounded-full border-0 px-[10px] text-[13px] font-semibold',
        badgeClasses[status],
      )}
    >
      <span aria-hidden className={cn('size-[8px] shrink-0 rounded-full', dotClasses[status])} />
      {realtimeStatusLabels[status][locale]}
    </button>
  );
};
