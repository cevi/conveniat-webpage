import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { WifiOff } from 'lucide-react';
import type React from 'react';

const titleText: StaticTranslationString = {
  de: 'Keine Live-Verbindung',
  en: 'No live connection',
  fr: 'Pas de connexion en direct',
};
const descriptionText: StaticTranslationString = {
  de: 'Neue Meldungen erscheinen nicht automatisch.',
  en: 'New alerts do not appear automatically.',
  fr: "Les nouvelles alertes n'apparaissent pas automatiquement.",
};
const reconnectText: StaticTranslationString = {
  de: 'Neu verbinden',
  en: 'Reconnect',
  fr: 'Reconnecter',
};

/** Says that the page no longer hears of new alerts, and offers to connect again. */
export const RealtimeWarning: React.FC<{
  className?: string;
  onReconnect: () => void;
  locale: Locale;
}> = ({ className, onReconnect, locale }) => (
  <div
    role="alert"
    className={cn(
      'bg-danger flex items-center gap-[12px] px-[14px] py-[10px] text-[14px] leading-[19px] text-white',
      className,
    )}
  >
    <WifiOff className="size-[20px] shrink-0 @max-[960px]:hidden" aria-hidden />
    <span className="min-w-0 flex-1">
      <strong className="block font-semibold">{titleText[locale]}</strong>
      {descriptionText[locale]}
    </span>
    <button
      type="button"
      onClick={onReconnect}
      className="h-[44px] shrink-0 cursor-pointer rounded-[8px] border border-solid border-white/60 bg-transparent px-[14px] text-[14px] font-semibold text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      {reconnectText[locale]}
    </button>
  </div>
);
