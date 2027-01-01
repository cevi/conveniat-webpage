'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import { EmptyState } from '@/components/ui/empty-state';
import { SHEET_PEEK_ATTRIBUTE } from '@/components/ui/peek-sheet';
import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import { alertKindOf, alertNameOf } from '@/features/chat/components/alert-console/alert-texts';
import { useCampNow } from '@/features/chat/components/alert-console/use-camp-now';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { ChatStatus } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { BellOff, Lock, MapPinOff, Siren } from 'lucide-react';
import type React from 'react';

const searchPlaceholder: StaticTranslationString = {
  de: 'Name oder Nachricht suchen',
  en: 'Search name or message',
  fr: 'Chercher nom ou message',
};

const openLabel: StaticTranslationString = { de: 'Offen', en: 'Open', fr: 'En cours' };
const closedLabel: StaticTranslationString = {
  de: 'Abgeschlossen',
  en: 'Closed',
  fr: 'Closes',
};

const withNewsLabel: StaticTranslationString = {
  de: 'mit neuen Meldungen',
  en: 'with new messages',
  fr: 'avec de nouveaux messages',
};

const nothingFoundLabel: StaticTranslationString = {
  de: 'Keine Alarme gefunden',
  en: 'No alerts found',
  fr: 'Aucune alerte trouvée',
};

const noneOpenLabel: StaticTranslationString = {
  de: 'Keine offenen Alarme',
  en: 'No open alerts',
  fr: 'Aucune alerte en cours',
};

const noneClosedLabel: StaticTranslationString = {
  de: 'Keine abgeschlossenen Alarme',
  en: 'No closed alerts',
  fr: 'Aucune alerte close',
};

const introText: StaticTranslationString = {
  de: 'Wer in der App einen Notfall meldet, erscheint hier sofort.',
  en: 'Whoever reports an emergency in the app appears here at once.',
  fr: "Toute personne qui signale une urgence dans l'app apparaît ici aussitôt.",
};

/** Follows the number of messages nobody has read, for screen readers. */
const unreadLabel: StaticTranslationString = {
  de: 'ungelesen',
  en: 'unread',
  fr: 'non lus',
};

const withoutLocationLabel: StaticTranslationString = {
  de: 'ohne Standort',
  en: 'without location',
  fr: 'sans position',
};

const sinceMinutesText: StaticTranslationString = {
  de: 'seit {n} Min',
  en: 'for {n} min',
  fr: 'depuis {n} min',
};

const sinceTimeText: StaticTranslationString = {
  de: 'seit {time}',
  en: 'since {time}',
  fr: 'depuis {time}',
};

const MINUTE_MS = 60_000;
const CAMP_TIME_ZONE = 'Europe/Zurich';

/** The time of day at the camp, with the date in front unless it is today there. */
export const formatCampTime = (date: Date, now: number, locale: Locale): string => {
  const day = (value: Date | number): string =>
    new Date(value).toLocaleDateString('de-CH', { timeZone: CAMP_TIME_ZONE });
  return date.toLocaleString(locale, {
    timeZone: CAMP_TIME_ZONE,
    ...(day(date) !== day(now) && { day: '2-digit', month: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
  });
};

/** How long an open alert has been waiting: in minutes for the first hour, then since when. */
export const formatOpenSince = (raisedAt: Date, now: number, locale: Locale): string => {
  const minutes = Math.max(0, Math.floor((now - new Date(raisedAt).getTime()) / MINUTE_MS));
  if (minutes < 60) return sinceMinutesText[locale].replace('{n}', String(minutes));
  return sinceTimeText[locale].replace('{time}', formatCampTime(new Date(raisedAt), now, locale));
};

/** "seit 4 Min" in the colour of what is running now. */
export const OpenSincePill: React.FC<{ raisedAt: Date; now: number; locale: Locale }> = ({
  raisedAt,
  now,
  locale,
}) => (
  <span className="border-live-line bg-live-soft text-live-text shrink-0 rounded-full border px-2 text-[12px] leading-[18px] font-semibold whitespace-nowrap tabular-nums">
    {formatOpenSince(raisedAt, now, locale)}
  </span>
);

/** One alert of the list: what happened, whose it is, and what was said last. */
const AlertRow: React.FC<{
  chat: ChatWithMessagePreview;
  isSelected: boolean;
  onSelect: () => void;
  now: number;
  locale: Locale;
}> = ({ chat, isSelected, onSelect, now, locale }) => {
  const isClosed = chat.status === ChatStatus.CLOSED;
  const unreadCount = isSelected ? 0 : chat.unreadCount;
  const hasNoLocation = chat.alert !== undefined && chat.alert.location === undefined;
  const preview = chat.lastMessage?.messagePreview;
  const Icon = isClosed ? Lock : Siren;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={isSelected ? 'true' : undefined}
      className={cn(
        'focus-visible:focus-row flex w-full cursor-pointer items-center gap-3 px-5 py-3 text-left transition-colors',
        isSelected ? 'bg-tint' : 'hover:bg-quiet',
      )}
    >
      <span
        className={cn(
          'flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px]',
          isClosed ? 'bg-quiet text-green-700' : 'bg-danger-soft text-danger',
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="font-heading text-heading truncate text-[15px] font-bold">
            {alertKindOf(chat, locale)}
          </span>
          {!isClosed && chat.alert !== undefined && (
            <OpenSincePill raisedAt={chat.alert.raisedAt} now={now} locale={locale} />
          )}
          {isClosed && (
            <span className="shrink-0 text-[13px] text-green-700 tabular-nums">
              {formatCampTime(new Date(chat.lastUpdate), now, locale)}
            </span>
          )}
        </span>
        <span className="block truncate text-[14px] text-green-900">
          {alertNameOf(chat)}
          {hasNoLocation && (
            <span className="text-green-700">
              {' · '}
              <MapPinOff className="inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />{' '}
              {withoutLocationLabel[locale]}
            </span>
          )}
        </span>
        {preview !== undefined && (
          <span className="block truncate text-[13px] text-green-700">
            {typeof preview === 'object' ? preview[locale] : preview}
          </span>
        )}
      </span>
      {unreadCount > 0 && (
        <span className="bg-danger flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-bold text-white tabular-nums">
          <span aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>
          <span className="sr-only">
            {unreadCount} {unreadLabel[locale]}
          </span>
        </span>
      )}
    </button>
  );
};

/** A row while the list loads, as high as the row that replaces it. */
const RowSkeleton: React.FC = () => (
  <div className="flex items-center gap-3 px-5 py-3" aria-hidden="true">
    <div className="bg-quiet h-[38px] w-[38px] shrink-0 animate-pulse rounded-[10px]" />
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="bg-quiet h-4 w-40 animate-pulse rounded" />
      <div className="bg-quiet h-3.5 w-28 animate-pulse rounded" />
      <div className="bg-quiet h-3 w-48 animate-pulse rounded" />
    </div>
  </div>
);

interface AlertListProperties {
  openChats: ChatWithMessagePreview[];
  /** `undefined` until they are asked for. */
  closedChats: ChatWithMessagePreview[] | undefined;
  selectedChatId: string | undefined;
  onSelectChat: (id: string) => void;
  loading: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  showClosed: boolean;
  onShowClosedChange: (show: boolean) => void;
  locale: Locale;
}

/**
 * The open or the closed alerts, with a search. It stands in the sheet over the map, so its top,
 * the switch, the search and the first two alerts, is what the sheet shows at its peek.
 */
export const AlertList: React.FC<AlertListProperties> = ({
  openChats,
  closedChats,
  selectedChatId,
  onSelectChat,
  loading,
  searchQuery,
  onSearchChange,
  showClosed,
  onShowClosedChange,
  locale,
}) => {
  const now = useCampNow();
  const chats = showClosed ? (closedChats ?? []) : openChats;
  const isSearching = searchQuery !== '';
  const isLoading = loading && chats.length === 0;
  // on the other tab, nothing else in the list would tell of a new alert
  const hasHiddenNews = showClosed && openChats.some((chat) => chat.unreadCount > 0);
  // a search lists only some of the alerts, so its result says nothing about how many there are
  const openCount = isSearching || loading ? '' : ` · ${openChats.length}`;

  let emptyText = showClosed ? noneClosedLabel[locale] : noneOpenLabel[locale];
  if (isSearching) emptyText = nothingFoundLabel[locale];
  const peekIndex = Math.min(1, chats.length - 1);

  return (
    <div className="-mx-5">
      <div className="flex flex-col gap-2.5 px-5 pb-3">
        <div className={segmentedTrackClassName}>
          <button
            type="button"
            aria-pressed={!showClosed}
            onClick={() => onShowClosedChange(false)}
            className={cn(
              segmentClassName(!showClosed),
              'flex-1 gap-1.5 text-[14px] font-semibold',
            )}
          >
            {openLabel[locale]}
            <span className="tabular-nums">{openCount}</span>
            {hasHiddenNews && (
              <span
                role="img"
                aria-label={withNewsLabel[locale]}
                className="bg-danger h-2 w-2 rounded-full"
              />
            )}
          </button>
          <button
            type="button"
            aria-pressed={showClosed}
            onClick={() => onShowClosedChange(true)}
            className={cn(segmentClassName(showClosed), 'flex-1 text-[14px] font-semibold')}
          >
            {closedLabel[locale]}
          </button>
        </div>
        <AppSearchBar
          placeholder={searchPlaceholder[locale]}
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          onClear={() => onSearchChange('')}
        />
      </div>
      {isLoading && (
        <div
          className="divide-line border-line divide-y border-t"
          {...{ [SHEET_PEEK_ATTRIBUTE]: '' }}
        >
          <RowSkeleton />
          <RowSkeleton />
        </div>
      )}
      {!isLoading && chats.length === 0 && (
        <div className="border-line border-t" {...{ [SHEET_PEEK_ATTRIBUTE]: '' }}>
          <EmptyState
            icon={BellOff}
            title={emptyText}
            description={!isSearching && !showClosed ? introText[locale] : undefined}
            className="py-6"
          />
        </div>
      )}
      {!isLoading && chats.length > 0 && (
        <ul className="divide-line border-line divide-y border-y">
          {chats.map((chat, index) => (
            <li key={chat.id} {...(index === peekIndex && { [SHEET_PEEK_ATTRIBUTE]: '' })}>
              <AlertRow
                chat={chat}
                isSelected={selectedChatId === chat.id}
                onSelect={() => onSelectChat(chat.id)}
                now={now}
                locale={locale}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
