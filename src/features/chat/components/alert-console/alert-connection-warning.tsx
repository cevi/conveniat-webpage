'use client';

import { formatCampTime } from '@/features/chat/components/alert-console/alert-list';
import { useCampNow } from '@/features/chat/components/alert-console/use-camp-now';
import type { RealtimeConnectionStatus } from '@/features/chat/utils/realtime-connection';
import { useOnlineStatus } from '@/hooks/use-online-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { WifiOff } from 'lucide-react';
import type React from 'react';

const notLiveText: StaticTranslationString = {
  de: 'Keine Live-Verbindung. Neue Alarme erscheinen nicht.',
  en: 'No live connection. New alerts do not appear.',
  fr: "Pas de connexion en direct. Les nouvelles alertes n'apparaissent pas.",
};

const offlineText: StaticTranslationString = {
  de: 'Offline. Neue Alarme erscheinen nicht.',
  en: 'Offline. New alerts do not appear.',
  fr: "Hors ligne. Les nouvelles alertes n'apparaissent pas.",
};

const asOfText: StaticTranslationString = {
  de: 'Stand {time}',
  en: 'As of {time}',
  fr: 'État à {time}',
};

const reconnectText: StaticTranslationString = {
  de: 'Neu verbinden',
  en: 'Reconnect',
  fr: 'Reconnecter',
};

/**
 * Says that the screen no longer hears of new alerts, since when it shows what it shows, and
 * offers to connect again. A dead stream looks exactly like a quiet night, so it is red: for the
 * Einsatzzentrale it means an alert may be waiting unseen. Without any connection reconnecting
 * cannot help, so the button is left out then.
 */
export const AlertConnectionWarning: React.FC<{
  status: RealtimeConnectionStatus;
  /** when the stream last said something, for "Stand 14:36" */
  lastSignalAt: number | undefined;
  onReconnect: () => void;
  locale: Locale;
  className?: string;
}> = ({ status, lastSignalAt, onReconnect, locale, className }) => {
  const isOnline = useOnlineStatus();
  const now = useCampNow();
  if (status !== 'offline' && isOnline) return <></>;

  return (
    <div
      role="alert"
      className={cn(
        'bg-danger-soft border-danger-line text-danger-text flex min-h-[52px] items-center gap-2.5 border-b py-1.5 pr-2 pl-4 text-[14px] leading-snug',
        className,
      )}
    >
      <WifiOff className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {(isOnline ? notLiveText : offlineText)[locale]}
        {lastSignalAt !== undefined && (
          <>
            {' '}
            <span className="whitespace-nowrap tabular-nums">
              {asOfText[locale].replace(
                '{time}',
                formatCampTime(new Date(lastSignalAt), now, locale),
              )}
            </span>
          </>
        )}
      </span>
      {isOnline && (
        <button
          type="button"
          onClick={onReconnect}
          className="border-danger-line text-danger-text hover:bg-danger-soft focus-visible:focus-surface-danger h-11 shrink-0 cursor-pointer rounded-xl border bg-white px-3 text-[14px] font-semibold"
        >
          {reconnectText[locale]}
        </button>
      )}
    </div>
  );
};
