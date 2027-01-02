'use client';

import { useSelectedAlert } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/einsatzzentrale/components/use-selected-alert';
import { SafeErrorBoundary } from '@/components/error-boundary/safe-error-boundary';
import { SubpageHeader } from '@/components/header/subpage-header';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { EmptyState } from '@/components/ui/empty-state';
import type { SheetSnap } from '@/components/ui/peek-sheet';
import {
  AlertActionBar,
  AlertMoreActions,
  ReopenAlertButton,
} from '@/features/chat/components/alert-console/alert-actions';
import { AlertConnectionWarning } from '@/features/chat/components/alert-console/alert-connection-warning';
import {
  AlertInput,
  AlertReadOnlyNotice,
} from '@/features/chat/components/alert-console/alert-input';
import { AlertList, OpenSincePill } from '@/features/chat/components/alert-console/alert-list';
import { AlertMessages } from '@/features/chat/components/alert-console/alert-messages';
import { AlertReporterCard } from '@/features/chat/components/alert-console/alert-reporter-card';
import {
  alertKindOf,
  alertNameOf,
  alertShortNameOf,
} from '@/features/chat/components/alert-console/alert-texts';
import { useCampNow } from '@/features/chat/components/alert-console/use-camp-now';
import { LocationFallback } from '@/features/chat/components/chat-view/message/location-message';
import { ChatActionsProvider } from '@/features/chat/context/chat-actions-context';
import { ChatIdProvider } from '@/features/chat/context/chat-id-context';
import { useAdminChatManagement } from '@/features/chat/hooks/use-admin-chat-management';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { AlertMap } from '@/features/map/components/alert-map/alert-map';
import type { AlertPin } from '@/features/map/components/alert-map/alert-pins';
import { ALERT_LIST_AREA_ATTRIBUTE } from '@/features/map/components/alert-map/alert-pins';
import type { InitialMapPose } from '@/features/map/types/types';
import type { AlertConsoleAccess } from '@/hooks/use-alert-access';
import { useAlertAccess } from '@/hooks/use-alert-access';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useIsDesktop } from '@/hooks/use-is-desktop';
import { ChatStatus } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Maximize2, Minimize2, ShieldOff } from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';

const otherNewsText: StaticTranslationString = {
  de: 'andere mit neuen Meldungen',
  en: 'others with new messages',
  fr: 'autres avec de nouveaux messages',
};

const listTitle: StaticTranslationString = { de: 'Alarme', en: 'Alerts', fr: 'Alertes' };

const noAccessTitle: StaticTranslationString = {
  de: 'Nur für die Einsatzzentrale',
  en: 'For the Einsatzzentrale only',
  fr: 'Réservé à l’Einsatzzentrale',
};

const noAccessText: StaticTranslationString = {
  de: 'Die Alarme sehen die Einsatzzentrale, das LVZ und die Sicherheit. Einen Notfall meldest du unter Notfall.',
  en: 'The alerts are for the Einsatzzentrale, the LVZ and security. You report an emergency under Emergency.',
  fr: 'Les alertes sont pour l’Einsatzzentrale, le LVZ et la sécurité. Tu signales une urgence sous Urgence.',
};

const enlargeChatText: StaticTranslationString = {
  de: 'Chat vergrössern',
  en: 'Enlarge the chat',
  fr: 'Agrandir le chat',
};

const shrinkChatText: StaticTranslationString = {
  de: 'Chat verkleinern',
  en: 'Shrink the chat',
  fr: 'Réduire le chat',
};

/** Where the app's map pages stand: below the header and the offline bar, above the tab bar. */
const SCREEN_CLASS_NAME =
  'bg-page fixed top-[calc(var(--app-header-height)+var(--offline-banner-height,0px))] left-0 h-[calc(100dvh-var(--app-header-height)-var(--offline-banner-height,0px))] w-full pb-(--app-tab-bar-height) xl:left-(--app-content-left) xl:w-[calc(100vw-var(--app-content-left))]';

const SEARCH_DEBOUNCE_MS = 300;

/** The search as typed, and the same once the typing paused, which is what the server gets. */
const useDebouncedSearch = (): [string, string, (query: string) => void] => {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect((): (() => void) => {
    const timer = setTimeout((): void => setDebounced(query), SEARCH_DEBOUNCE_MS);
    return (): void => clearTimeout(timer);
  }, [query]);
  return [query, debounced, setQuery];
};

/** The alerts on the map, the open one kept there while the list shows the others. */
const pinsOf = (
  listed: ChatWithMessagePreview[],
  selected: ChatWithMessagePreview | undefined,
  locale: Locale,
): AlertPin[] => {
  const isSelectedListed = listed.some((chat) => chat.id === selected?.id);
  const onMap = selected && !isSelectedListed ? [...listed, selected] : listed;
  return onMap.flatMap((chat) =>
    chat.alert?.location === undefined
      ? []
      : [
          {
            id: chat.id,
            ...chat.alert.location,
            name: alertShortNameOf(chat),
            detail: alertKindOf(chat, locale),
            hasNews: chat.unreadCount > 0 && chat.id !== selected?.id,
            isClosed: chat.status === ChatStatus.CLOSED,
          },
        ],
  );
};

/** The alerts for a user who reads or handles them. */
const AlertConsoleContent: React.FC<{
  access: Exclude<AlertConsoleAccess, 'none'>;
  initialMapPose: InitialMapPose;
  locale: Locale;
}> = ({ access, initialMapPose, locale }) => {
  const canHandle = access === 'handle';
  const isDesktop = useIsDesktop();
  const now = useCampNow();
  const { selectedId, select, leave } = useSelectedAlert();
  const [searchQuery, debouncedSearch, setSearchQuery] = useDebouncedSearch();
  const [showClosed, setShowClosed] = useState(false);
  const [listSnap, setListSnap] = useState<SheetSnap>('peek');
  // which alert's strip covers its chat; the next alert starts with its place in the strip
  const [maximizedStripOf, setMaximizedStripOf] = useState<string | undefined>();
  const isStripMaximized = selectedId !== undefined && maximizedStripOf === selectedId;
  const [isChatMaximized, setIsChatMaximized] = useState(false);

  const {
    chats: openChats,
    closedChats,
    selectedChat,
    messages,
    currentUserId,
    loadingChats,
    loadingMessages,
    sending,
    realtimeStatus,
    lastSignalAt,
    reconnectRealtime,
    sendMessage,
    closeChat,
    reopenChat,
  } = useAdminChatManagement({
    canHandle,
    selectedChatId: selectedId,
    showClosed,
    debouncedSearch,
    locale,
  });

  const listed = showClosed ? (closedChats ?? []) : openChats;
  const pins = pinsOf(listed, selectedChat, locale);
  // on a phone the open alert covers the list, so its back button counts the others with news
  const otherNewsCount = openChats.filter(
    (chat) => chat.unreadCount > 0 && chat.id !== selectedId,
  ).length;
  const location = selectedChat?.alert?.location;
  const mapFallback = location && <LocationFallback {...location} />;
  // an alert opened from a link, whose chat has not loaded yet, shows the list until it has
  const hasAlert = selectedId !== undefined && selectedChat !== undefined;
  // archiving leaves the status open, but nobody writes in the chat until it is reopened
  const isClosed = selectedChat?.status === ChatStatus.CLOSED || selectedChat?.isArchived === true;

  const warning = (
    <AlertConnectionWarning
      status={realtimeStatus}
      lastSignalAt={lastSignalAt}
      onReconnect={reconnectRealtime}
      locale={locale}
    />
  );

  const actionProperties = selectedChat && {
    chatId: selectedChat.id,
    name: alertShortNameOf(selectedChat),
    location,
    isClosed,
    canHandle,
    onClose: async (): Promise<void> => {
      await closeChat();
      // the closed alert leaves the list of the open ones, and the screen with it
      leave();
    },
    onReopen: async (): Promise<void> => {
      await reopenChat();
      // it is among the open ones now
      setShowClosed(false);
    },
    locale,
  };

  // one map at a time: on a phone the list's map gives way to the strip above an alert
  const showsListMap = isDesktop || !hasAlert;
  const ChatSizeIcon = isChatMaximized ? Minimize2 : Maximize2;

  return (
    <div className={SCREEN_CLASS_NAME}>
      <div className="flex h-full min-h-0 flex-col xl:flex-row">
        {/* the list and all alerts on the map; on a desktop the list stays beside an open alert */}
        {showsListMap && (
          <div
            className={cn('relative flex min-h-0 flex-1 flex-col', {
              'xl:w-[380px] xl:flex-none': hasAlert && isChatMaximized,
            })}
          >
            {!hasAlert && warning}
            {/* a failing map must never take down the list */}
            <SafeErrorBoundary fallback={<div className="bg-map-ground min-h-0 flex-1" />}>
              <AlertMap
                className={cn('min-h-0 flex-1', { 'xl:hidden': hasAlert && isChatMaximized })}
                initialMapPose={initialMapPose}
                pins={pins}
                selectedId={selectedId}
                onSelect={select}
                locale={locale}
              />
            </SafeErrorBoundary>
            <BottomSheet
              modal={false}
              open
              // the list is the page itself, so pulling it down lowers it to its peek
              onOpenChange={(open) => {
                if (!open) setListSnap('peek');
              }}
              showClose={false}
              title={listTitle[locale]}
              snap={listSnap}
              onSnapChange={setListSnap}
              contentKey="alerts"
              areaAttribute={ALERT_LIST_AREA_ATTRIBUTE}
            >
              <AlertList
                openChats={openChats}
                closedChats={closedChats}
                selectedChatId={selectedId}
                onSelectChat={select}
                loading={loadingChats}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                showClosed={showClosed}
                onShowClosedChange={setShowClosed}
                locale={locale}
              />
            </BottomSheet>
          </div>
        )}

        {selectedChat && actionProperties && hasAlert && (
          <ChatIdProvider chatId={selectedChat.id}>
            <ChatActionsProvider>
              {/* on a phone in the place of the app header: back to the list, and the ⋯ */}
              <SubpageHeader
                title={alertKindOf(selectedChat, locale)}
                description={alertNameOf(selectedChat)}
                locale={locale}
                fallbackHref="/app/einsatzzentrale"
                onBack={leave}
                backBadgeCount={otherNewsCount}
                backBadgeText={otherNewsText[locale]}
                actions={<AlertMoreActions {...actionProperties} />}
              />
              <section
                aria-label={alertNameOf(selectedChat)}
                className={cn(
                  'border-line relative flex min-h-0 flex-1 flex-col xl:border-l',
                  isChatMaximized ? 'xl:flex-1' : 'xl:w-[440px] xl:flex-none',
                )}
              >
                {warning}
                {/* on a desktop the app header stays, so the alert names itself here */}
                <div className="border-line hidden h-16 shrink-0 items-center gap-1 border-b bg-white pr-2 pl-4 xl:flex">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-heading text-heading truncate text-[17px] font-bold">
                        {alertKindOf(selectedChat, locale)}
                      </h2>
                      {!isClosed && selectedChat.alert !== undefined && (
                        <OpenSincePill
                          raisedAt={selectedChat.alert.raisedAt}
                          now={now}
                          locale={locale}
                        />
                      )}
                    </div>
                    <p className="truncate text-[13px] text-green-700">
                      {alertNameOf(selectedChat)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsChatMaximized((isMaximized) => !isMaximized)}
                    aria-label={(isChatMaximized ? shrinkChatText : enlargeChatText)[locale]}
                    aria-pressed={isChatMaximized}
                    className="focus-visible:focus-surface hover:bg-quiet flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-900"
                  >
                    <ChatSizeIcon className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <AlertMoreActions {...actionProperties} />
                </div>

                {!isDesktop && location !== undefined && (
                  <SafeErrorBoundary fallback={mapFallback ?? <div />}>
                    <AlertMap
                      className={cn(
                        'border-line shrink-0 border-b',
                        isStripMaximized
                          ? 'absolute! inset-0 z-20'
                          : 'h-[150px] [&_.maplibregl-ctrl-bottom-left]:hidden [&_.maplibregl-ctrl-top-right]:hidden',
                      )}
                      initialMapPose={initialMapPose}
                      pins={pins}
                      selectedId={selectedId}
                      onSelect={select}
                      isMaximized={isStripMaximized}
                      onToggleMaximize={() =>
                        setMaximizedStripOf(isStripMaximized ? undefined : selectedId)
                      }
                      unavailableFallback={mapFallback}
                      locale={locale}
                    >
                      {!isStripMaximized && selectedChat.alert !== undefined && !isClosed && (
                        <span className="pointer-events-none absolute bottom-2.5 left-3 z-10">
                          <OpenSincePill
                            raisedAt={selectedChat.alert.raisedAt}
                            now={now}
                            locale={locale}
                          />
                        </span>
                      )}
                    </AlertMap>
                  </SafeErrorBoundary>
                )}

                <AlertActionBar {...actionProperties} />

                <AlertMessages
                  messages={messages}
                  currentUserId={currentUserId}
                  loading={loadingMessages}
                  locale={locale}
                  opening={
                    <AlertReporterCard
                      chatId={selectedChat.id}
                      canAddMembers={canHandle && !isClosed}
                      locale={locale}
                    />
                  }
                />

                <div className="border-line bg-page shrink-0 border-t px-3 pt-2 pb-3">
                  {canHandle ? (
                    <AlertInput
                      chatId={selectedChat.id}
                      recipient={alertShortNameOf(selectedChat)}
                      onSendMessage={sendMessage}
                      sending={sending}
                      locked={isClosed}
                      reopenAction={<ReopenAlertButton {...actionProperties} />}
                      locale={locale}
                    />
                  ) : (
                    <AlertReadOnlyNotice locale={locale} />
                  )}
                </div>
              </section>
            </ChatActionsProvider>
          </ChatIdProvider>
        )}
      </div>
    </div>
  );
};

/**
 * The emergency alerts for the Einsatzzentrale, the LVZ and security: the list over a map of all
 * of them, and the chat of the one that is open. The Einsatzzentrale answers, calls and closes;
 * the others read. Anybody else learns who it is for.
 */
export const AlertConsole: React.FC<{ initialMapPose: InitialMapPose }> = ({ initialMapPose }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const access = useAlertAccess();
  const isGuest = useAuthStatus() === 'unauthenticated';

  if (access === 'read' || access === 'handle') {
    return <AlertConsoleContent access={access} initialMapPose={initialMapPose} locale={locale} />;
  }
  if (access === 'none' || isGuest) {
    return (
      <div className={SCREEN_CLASS_NAME}>
        <EmptyState
          icon={ShieldOff}
          title={noAccessTitle[locale]}
          description={noAccessText[locale]}
        />
      </div>
    );
  }
  // while it is not known yet, the map's empty ground, where the map will be
  return <div className={cn(SCREEN_CLASS_NAME, 'bg-map-ground')} />;
};
