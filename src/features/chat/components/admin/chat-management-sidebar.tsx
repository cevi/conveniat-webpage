import { iconButtonClasses } from '@/features/chat/components/admin/admin-chat-styles';
import { alertKindOf, alertNameOf } from '@/features/chat/components/admin/alert-texts';
import { RealtimeStatusBadge } from '@/features/chat/components/admin/realtime-status-badge';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import type { RealtimeConnectionStatus } from '@/features/chat/utils/realtime-connection';

import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ShimmerEffect } from '@payloadcms/ui';
import { AnimatePresence, motion } from 'framer-motion';
import { BellOff, RefreshCw, Search } from 'lucide-react';
import React from 'react';

const searchPlaceholder: StaticTranslationString = {
  de: 'Name oder Nachricht suchen',
  en: 'Search name or message',
  fr: 'Chercher nom ou message',
};

const refreshLabel: StaticTranslationString = {
  de: 'Aktualisieren',
  en: 'Refresh',
  fr: 'Actualiser',
};

const openLabel: StaticTranslationString = { de: 'Offen', en: 'Open', fr: 'En cours' };
const closedLabel: StaticTranslationString = { de: 'Geschlossen', en: 'Closed', fr: 'Fermées' };

const withNewsLabel: StaticTranslationString = {
  de: 'mit neuen Meldungen',
  en: 'with new messages',
  fr: 'avec de nouveaux messages',
};

const nothingFoundLabel: StaticTranslationString = {
  de: 'Keine Notfälle gefunden',
  en: 'No alerts found',
  fr: 'Aucune alerte trouvée',
};

const noneOpenLabel: StaticTranslationString = {
  de: 'Keine offenen Notfälle',
  en: 'No open alerts',
  fr: 'Aucune alerte en cours',
};

const noneClosedLabel: StaticTranslationString = {
  de: 'Keine geschlossenen Notfälle',
  en: 'No closed alerts',
  fr: 'Aucune alerte fermée',
};

/** Follows the number of messages nobody has read. */
const unreadLabel: StaticTranslationString = { de: 'neu', en: 'new', fr: 'non lus' };

const withoutLocationLabel: StaticTranslationString = {
  de: 'ohne Standort',
  en: 'without location',
  fr: 'sans position',
};

const justNowLabel: StaticTranslationString = {
  de: 'gerade eben',
  en: 'just now',
  fr: "à l'instant",
};

const MINUTE_MS = 60_000;

/** How long ago within the last hour, the time of day for today, the date otherwise. */
const formatLastUpdate = (lastUpdate: Date, now: number, locale: Locale): string => {
  const date = new Date(lastUpdate);
  const minutes = Math.floor((now - date.getTime()) / MINUTE_MS);
  if (minutes < 1) return justNowLabel[locale];
  if (minutes < 60) {
    return new Intl.RelativeTimeFormat(locale, { style: 'short' }).format(-minutes, 'minute');
  }
  if (date.toDateString() === new Date(now).toDateString()) {
    return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
};

/** The clock the list counts from; it moves on although nothing else on the page changes. */
const useNow = (): number => {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE_MS / 4);
    return (): void => clearInterval(timer);
  }, []);
  return now;
};

/** One alert of the list. What nobody has read yet has a red edge and its count. */
const ChatRow: React.FC<{
  chat: ChatWithMessagePreview;
  isSelected: boolean;
  onSelect: () => void;
  now: number;
  locale: Locale;
}> = ({ chat, isSelected, onSelect, now, locale }) => {
  const isUnread = chat.unreadCount > 0 && !isSelected;
  const hasNoLocation = chat.alert !== undefined && chat.alert.location === undefined;
  const preview = chat.lastMessage?.messagePreview;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={isSelected ? 'true' : undefined}
      className={cn(
        'block w-full cursor-pointer border-0 border-b border-l-4 border-solid border-b-(--theme-elevation-150) border-l-transparent bg-(--theme-elevation-0) py-[11px] pr-[20px] pl-[16px] text-left text-[14px] leading-[20px] text-(--theme-elevation-800) hover:bg-(--theme-elevation-50) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--theme-elevation-800)',
        {
          'border-l-(--theme-elevation-800) bg-(--theme-elevation-100) hover:bg-(--theme-elevation-100)':
            isSelected,
          'border-l-danger': isUnread,
        },
      )}
    >
      <span className="flex items-baseline justify-between gap-[10px]">
        <span className="min-w-0 truncate font-semibold">{alertNameOf(chat)}</span>
        <span className="shrink-0 text-[13px] text-(--theme-elevation-600) tabular-nums">
          {formatLastUpdate(chat.lastUpdate, now, locale)}
        </span>
      </span>
      <span className="flex min-h-[24px] items-center justify-between gap-[10px]">
        <span className="min-w-0 truncate">
          {chat.alert && alertKindOf(chat, locale)}
          {hasNoLocation && `, ${withoutLocationLabel[locale]}`}
        </span>
        {isUnread && (
          <span className="bg-danger shrink-0 rounded-full px-[8px] text-[12px] leading-[20px] font-semibold text-white">
            {chat.unreadCount} {unreadLabel[locale]}
          </span>
        )}
      </span>
      <span className="block truncate text-[13px] text-(--theme-elevation-600)">
        {typeof preview === 'object' ? preview[locale] : preview}
      </span>
    </button>
  );
};

/** One of the two halves of the switch between open and closed alerts. */
const Tab: React.FC<{ isActive: boolean; onClick: () => void; children: React.ReactNode }> = ({
  isActive,
  onClick,
  children,
}) => (
  <button
    type="button"
    aria-pressed={isActive}
    onClick={onClick}
    className={cn(
      'flex h-[34px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-[8px] border-0 bg-transparent text-[14px] font-medium text-(--theme-elevation-600) tabular-nums focus-visible:outline-2 focus-visible:outline-(--theme-elevation-800) @max-[960px]:h-[44px]',
      {
        'bg-(--theme-elevation-0) text-(--theme-elevation-800) shadow-sm dark:bg-(--theme-elevation-200)':
          isActive,
      },
    )}
  >
    {children}
  </button>
);

interface ChatManagementSidebarProperties {
  className?: string;
  title: string;
  /** Says what the page is for while there is nothing on it. */
  intro: string;
  openChats: ChatWithMessagePreview[];
  /** `undefined` until they are asked for. */
  closedChats: ChatWithMessagePreview[] | undefined;
  selectedChatId: string | undefined;
  onSelectChat: (id: string) => void;
  loadingChats: boolean;
  loadingMessages: boolean;
  onRefresh: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  showClosed: boolean;
  onShowClosedChange: (show: boolean) => void;
  locale: Locale;
  realtimeStatus: RealtimeConnectionStatus;
  lastSignalAt: number | undefined;
  onReconnect: () => void;
}

export const ChatManagementSidebar: React.FC<ChatManagementSidebarProperties> = ({
  className,
  title,
  intro,
  openChats,
  closedChats,
  selectedChatId,
  onSelectChat,
  loadingChats,
  loadingMessages,
  onRefresh,
  searchQuery,
  onSearchChange,
  showClosed,
  onShowClosedChange,
  locale,
  realtimeStatus,
  lastSignalAt,
  onReconnect,
}) => {
  const now = useNow();
  const scrollContainerReference = React.useRef<HTMLDivElement>(null);

  const handleScroll = (): void => {
    if (scrollContainerReference.current) {
      sessionStorage.setItem(
        `chat-sidebar-scroll-${title}`,
        String(scrollContainerReference.current.scrollTop),
      );
    }
  };

  const hasRestoredScrollReference = React.useRef(false);

  React.useEffect(() => {
    hasRestoredScrollReference.current = false;
  }, [title]);

  React.useEffect(() => {
    if (!loadingChats && scrollContainerReference.current && !hasRestoredScrollReference.current) {
      hasRestoredScrollReference.current = true;
      const saved = sessionStorage.getItem(`chat-sidebar-scroll-${title}`);
      if (saved !== null && saved !== '') {
        const container = scrollContainerReference.current;
        const targetScroll = Number(saved);
        requestAnimationFrame(() => {
          container.scrollTop = targetScroll;
        });
      }
    }
  }, [loadingChats, title]);

  const chats = showClosed ? (closedChats ?? []) : openChats;
  const isSearching = searchQuery !== '';
  const isRefreshing = loadingChats || loadingMessages;
  // on the other tab, nothing else on the page would tell of a new alert
  const hasHiddenNews = showClosed && openChats.some((chat) => chat.unreadCount > 0);
  // a search lists only some of the chats, so its result says nothing about how many there are
  const countOf = (list: ChatWithMessagePreview[] | undefined): string =>
    list === undefined || isSearching || loadingChats ? '' : ` ${list.length}`;

  let emptyText = showClosed ? noneClosedLabel[locale] : noneOpenLabel[locale];
  if (isSearching) emptyText = nothingFoundLabel[locale];

  return (
    <section
      className={cn(
        'flex min-h-0 flex-col border-0 border-r border-solid border-(--theme-elevation-150) @max-[960px]:border-r-0',
        className,
      )}
    >
      <div className="flex items-center gap-[4px] pt-[16px] pr-[12px] pl-[20px]">
        <h1 className="m-0 mr-auto text-[19px] leading-[28px] font-semibold tracking-tight">
          {title}
        </h1>
        <RealtimeStatusBadge
          status={realtimeStatus}
          lastSignalAt={lastSignalAt}
          onReconnect={onReconnect}
          locale={locale}
        />
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label={refreshLabel[locale]}
          title={refreshLabel[locale]}
          className={iconButtonClasses}
        >
          <RefreshCw className={cn('size-[16px]', { 'animate-spin': isRefreshing })} aria-hidden />
        </button>
      </div>
      <div className="mx-[20px] mt-[10px] flex rounded-[10px] bg-(--theme-elevation-100) p-[3px]">
        <Tab isActive={!showClosed} onClick={() => onShowClosedChange(false)}>
          {openLabel[locale]}
          {countOf(openChats)}
          {hasHiddenNews && (
            <span
              role="img"
              aria-label={withNewsLabel[locale]}
              className="bg-danger size-[8px] rounded-full"
            />
          )}
        </Tab>
        <Tab isActive={showClosed} onClick={() => onShowClosedChange(true)}>
          {closedLabel[locale]}
          {countOf(closedChats)}
        </Tab>
      </div>
      <div className="relative mx-[20px] mt-[10px] mb-[14px] text-(--theme-elevation-600)">
        <Search
          className="pointer-events-none absolute top-1/2 left-[12px] size-[16px] -translate-y-1/2"
          aria-hidden
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder[locale]}
          aria-label={searchPlaceholder[locale]}
          className="box-border h-[40px] w-full rounded-[8px] border border-solid border-(--theme-elevation-250) bg-(--theme-elevation-0) pr-[12px] pl-[36px] [font-family:inherit] text-[14px] text-(--theme-elevation-800) placeholder:text-(--theme-elevation-600) focus:border-(--theme-elevation-800) focus:outline-none @max-[960px]:h-[44px] @max-[960px]:text-[16px]"
        />
      </div>
      <div
        ref={scrollContainerReference}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto border-0 border-t border-solid border-(--theme-elevation-150)"
      >
        {loadingChats && (
          <div className="flex flex-col gap-[8px] p-[16px]">
            {Array.from({ length: 5 }).map((_, index) => (
              <ShimmerEffect key={index} height="72px" />
            ))}
          </div>
        )}
        {!loadingChats && chats.length === 0 && (
          <div className="flex flex-col items-center px-[28px] py-[40px] text-center text-[14px] leading-[20px] text-(--theme-elevation-600)">
            <BellOff className="mb-[10px] size-[26px]" aria-hidden />
            <strong className="text-[15px] font-semibold text-(--theme-elevation-800)">
              {emptyText}
            </strong>
            {!isSearching && !showClosed && <p className="m-0 mt-[4px]">{intro}</p>}
          </div>
        )}
        {!loadingChats && (
          <AnimatePresence initial={false}>
            {chats.map((chat) => (
              <motion.div
                key={chat.id}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <ChatRow
                  chat={chat}
                  isSelected={selectedChatId === chat.id}
                  onSelect={() => onSelectChat(chat.id)}
                  now={now}
                  locale={locale}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </section>
  );
};
