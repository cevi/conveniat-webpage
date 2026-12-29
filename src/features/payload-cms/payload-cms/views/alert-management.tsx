'use client';

import { SafeErrorBoundary } from '@/components/error-boundary/safe-error-boundary';
import { AlertReporterCard } from '@/features/chat/components/admin/alert-reporter-card';
import { alertKindOf, alertShortNameOf } from '@/features/chat/components/admin/alert-texts';
import { ChatManagementHeader } from '@/features/chat/components/admin/chat-management-header';
import {
  ChatManagementInput,
  ChatManagementNotice,
} from '@/features/chat/components/admin/chat-management-input';
import { ChatManagementMessages } from '@/features/chat/components/admin/chat-management-messages';
import { ChatManagementSidebar } from '@/features/chat/components/admin/chat-management-sidebar';
import { RealtimeWarning } from '@/features/chat/components/admin/realtime-warning';
import { LocationFallback } from '@/features/chat/components/chat-view/message/location-message';
import { ChatActionsProvider } from '@/features/chat/context/chat-actions-context';
import { ChatIdProvider } from '@/features/chat/context/chat-id-context';
import { useAdminChatManagement } from '@/features/chat/hooks/use-admin-chat-management';
import { AlertMap } from '@/features/map/components/alert-map/alert-map';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { useServiceWorkerClientUrlResponder } from '@/hooks/use-service-worker-client-url-responder';
import { ChatStatus, ChatType } from '@/lib/prisma/enums';
import { TRPCProvider } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { SetStepNav, useAuth, useLocale } from '@payloadcms/ui';
import type React from 'react';
import { useEffect, useState } from 'react';

const titleText: StaticTranslationString = {
  de: 'Notfall Alarme',
  en: 'Emergency Alerts',
  fr: "Alertes d'urgence",
};
const introText: StaticTranslationString = {
  de: 'Wer in der App einen Notfall meldet, erscheint hier sofort.',
  en: 'Whoever reports an emergency in the app appears here at once.',
  fr: "Toute personne qui signale une urgence dans l'app apparaît ici aussitôt.",
};

const readOnlyText: StaticTranslationString = {
  de: 'Nur die Einsatzzentrale beantwortet und schliesst Alarme.',
  en: 'Only the Einsatzzentrale answers and closes alerts.',
  fr: 'Seule l’Einsatzzentrale répond aux alertes et les clôt.',
};

const closeTitle: StaticTranslationString = {
  de: 'Notfallmeldung abschliessen',
  en: 'Complete Emergency Alert',
  fr: "Clore l'alerte d'urgence",
};
const closeMessage: StaticTranslationString = {
  de: 'Sind Sie sicher, dass Sie diese Notfallmeldung als abgeschlossen markieren möchten? Der Chat wird für alle Benutzer gesperrt.',
  en: 'Are you sure you want to mark this emergency alert as completed? This will lock the chat for all users.',
  fr: "Voulez-vous vraiment marquer cette alerte d'urgence comme close ? Le chat sera verrouillé pour tous les utilisateurs.",
};
const closeConfirm: StaticTranslationString = { de: 'Abschliessen', en: 'Complete', fr: 'Clore' };
const closingText: StaticTranslationString = {
  de: 'Wird abgeschlossen...',
  en: 'Closing...',
  fr: 'Clôture en cours...',
};
const reopenTitle: StaticTranslationString = {
  de: 'Notfallmeldung wiederöffnen',
  en: 'Reopen Emergency Alert',
  fr: "Rouvrir l'alerte d'urgence",
};
const reopenMessage: StaticTranslationString = {
  de: 'Möchten Sie diese Notfallmeldung wiederöffnen? Der Benutzer kann dann wieder Nachrichten senden.',
  en: 'Do you want to reopen this emergency alert? This will allow the user to send messages again.',
  fr: "Voulez-vous rouvrir cette alerte d'urgence ? L'utilisateur pourra de nouveau envoyer des messages.",
};
const reopenConfirm: StaticTranslationString = { de: 'Wiederöffnen', en: 'Reopen', fr: 'Rouvrir' };
const reopeningText: StaticTranslationString = {
  de: 'Wird geöffnet...',
  en: 'Reopening...',
  fr: 'Réouverture en cours...',
};

const AlertManagementContent: React.FC = () => {
  const { code: locale } = useLocale() as { code: Locale };
  const { permissions } = useAuth();
  const canHandle = permissions?.globals?.['alert-management']?.update === true;
  const [selectedChatId, setSelectedChatId] = useState<string | undefined>(() => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition, @typescript-eslint/strict-boolean-expressions
    if (typeof globalThis !== 'undefined' && globalThis.location) {
      const params = new URLSearchParams(globalThis.location.search);
      return params.get('selectedChatId') ?? undefined;
    }
    return;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  const [isMapMaximized, setIsMapMaximized] = useState(false);
  const [isChatMaximized, setIsChatMaximized] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);

  // Report the live URL (including ?selectedChatId=...) to the service worker so
  // push notifications for the currently open chat are suppressed on this device.
  useServiceWorkerClientUrlResponder();

  // Sync to URL
  useEffect((): void => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition, @typescript-eslint/strict-boolean-expressions
    if (typeof globalThis !== 'undefined' && globalThis.location) {
      const url = new URL(globalThis.location.href);
      if (selectedChatId !== undefined && selectedChatId !== '') {
        url.searchParams.set('selectedChatId', selectedChatId);
      } else {
        url.searchParams.delete('selectedChatId');
      }
      globalThis.history.pushState({}, '', url.toString());
    }
  }, [selectedChatId]);

  // Debounce search
  useEffect((): (() => void) => {
    const timer = setTimeout((): void => setDebouncedSearch(searchQuery), 300);
    return (): void => clearTimeout(timer);
  }, [searchQuery]);

  const {
    chats: openChats,
    closedChats,
    selectedChat,
    messages,
    currentUserId,
    loadingChats,
    loadingMessages,
    sending,
    isClosing,
    isReopening,
    realtimeStatus,
    lastSignalAt,
    reconnectRealtime,
    fetchChats,
    sendMessage,
    closeChat,
    reopenChat,
  } = useAdminChatManagement({
    canHandle,
    selectedChatId,
    showClosed,
    debouncedSearch,
    locale,
  });

  const selectChat = (id: string): void => {
    setSelectedChatId(id);
    setIsMapMaximized(false);
  };

  const leaveChat = (): void => {
    setSelectedChatId(undefined);
    // the next alert starts with its place on the map
    setIsChatMaximized(false);
  };

  const handleCloseConfirm = async (): Promise<void> => {
    await closeChat();
    setIsModalOpen(false);
    // Deselect the closed chat, so that it can animate out of the list.
    leaveChat();
  };

  const handleReopenConfirm = async (): Promise<void> => {
    await reopenChat();
    setIsReopenModalOpen(false);
    // the chat is among the open ones now
    setShowClosed(false);
  };

  const listedChats = showClosed ? (closedChats ?? []) : openChats;
  // the selected alert stays on the map when the list shows the others
  const isSelectedListed = listedChats.some((chat) => chat.id === selectedChat?.id);
  const chatsOnMap =
    selectedChat && !isSelectedListed ? [...listedChats, selectedChat] : listedChats;
  const pins = chatsOnMap.flatMap((chat) =>
    chat.alert?.location === undefined
      ? []
      : [
          {
            id: chat.id,
            ...chat.alert.location,
            name: alertShortNameOf(chat),
            detail: alertKindOf(chat, locale),
            hasNews: chat.unreadCount > 0 && chat.id !== selectedChatId,
            isClosed: chat.status === ChatStatus.CLOSED,
          },
        ],
  );
  const selectedLocation = selectedChat?.alert?.location;
  const mapFallback = selectedLocation && <LocationFallback {...selectedLocation} />;

  const isOffline = realtimeStatus === 'offline';
  const hasChat = selectedChat !== undefined;
  // the list stays, so that a new alert is seen while the chat has the room of the map
  const isMapHidden = hasChat && isChatMaximized;

  return (
    <>
      <ConfirmationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={() => void handleCloseConfirm()}
        isSubmitting={isClosing}
        locale={locale}
        title={closeTitle[locale]}
        message={closeMessage[locale]}
        confirmLabel={closeConfirm[locale]}
        submittingText={closingText[locale]}
        confirmVariant="danger"
      />
      <ConfirmationModal
        isOpen={isReopenModalOpen}
        onClose={() => setIsReopenModalOpen(false)}
        onConfirm={() => void handleReopenConfirm()}
        isSubmitting={isReopening}
        locale={locale}
        title={reopenTitle[locale]}
        message={reopenMessage[locale]}
        confirmLabel={reopenConfirm[locale]}
        submittingText={reopeningText[locale]}
        confirmVariant="primary"
      />
      <SetStepNav nav={[{ label: titleText[locale] }]} />
      {/* Sized by its own width, not the window's, because the admin's menu takes from it. When
          narrow, it shows the list or the open chat, whose map is a strip under its header. */}
      <div className="@container flex h-[calc(100dvh-var(--app-header-height))] min-h-[480px] flex-col border-0 border-t border-solid border-(--theme-elevation-150) text-(--theme-elevation-800)">
        {isOffline && (
          <RealtimeWarning
            className={cn({ '@min-[960px]:hidden': !isMapHidden })}
            onReconnect={reconnectRealtime}
            locale={locale}
          />
        )}
        <div
          className={cn(
            'relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)]',
            hasChat
              ? 'grid-rows-[auto_auto_minmax(0,1fr)] @min-[960px]:grid-cols-[320px_minmax(0,1fr)_400px] @min-[960px]:grid-rows-[auto_minmax(0,1fr)] @min-[1300px]:grid-cols-[340px_minmax(0,1fr)_440px]'
              : 'grid-rows-[minmax(0,1fr)] @min-[960px]:grid-cols-[320px_minmax(0,1fr)] @min-[1300px]:grid-cols-[340px_minmax(0,1fr)]',
            {
              '@min-[960px]:grid-cols-[320px_0_minmax(0,1fr)] @min-[1300px]:grid-cols-[340px_0_minmax(0,1fr)]':
                isMapHidden,
            },
          )}
        >
          <ChatManagementSidebar
            className={cn('@min-[960px]:row-span-full', { '@max-[960px]:hidden': hasChat })}
            title={titleText[locale]}
            intro={introText[locale]}
            openChats={openChats}
            closedChats={closedChats}
            selectedChatId={selectedChatId}
            onSelectChat={selectChat}
            loadingChats={loadingChats}
            loadingMessages={loadingMessages}
            onRefresh={() => void fetchChats()}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            showClosed={showClosed}
            onShowClosedChange={setShowClosed}
            locale={locale}
            realtimeStatus={realtimeStatus}
            lastSignalAt={lastSignalAt}
            onReconnect={reconnectRealtime}
          />

          {selectedChat && (
            <ChatManagementHeader
              className={cn('@min-[960px]:col-start-3', { '@min-[960px]:border-l': !isMapHidden })}
              selectedChat={selectedChat}
              otherNewsCount={
                openChats.filter((chat) => chat.unreadCount > 0 && chat.id !== selectedChat.id)
                  .length
              }
              locale={locale}
              canHandle={canHandle}
              isMaximized={isChatMaximized}
              onToggleMaximize={() => setIsChatMaximized((isMaximized) => !isMaximized)}
              onBack={leaveChat}
              onCloseChat={() => setIsModalOpen(true)}
              onReopenChat={() => setIsReopenModalOpen(true)}
            />
          )}

          {/* a failing map must never take down the chat */}
          <SafeErrorBoundary fallback={mapFallback ?? <div />}>
            <AlertMap
              className={cn(
                '@min-[960px]:col-start-2 @min-[960px]:row-span-full @min-[960px]:row-start-1',
                {
                  '@max-[960px]:h-[132px] @max-[960px]:border-0 @max-[960px]:border-b @max-[960px]:border-solid @max-[960px]:border-(--theme-elevation-150) @max-[960px]:[&_.maplibregl-ctrl-scale]:hidden @max-[960px]:[&_.maplibregl-ctrl-top-right]:hidden':
                    !isMapMaximized,
                  '@max-[960px]:hidden': !hasChat || selectedLocation === undefined,
                  'absolute! inset-0 z-20': isMapMaximized,
                  hidden: isMapHidden,
                },
              )}
              pins={pins}
              selectedId={selectedChatId}
              onSelect={selectChat}
              isMaximized={isMapMaximized}
              onToggleMaximize={() => setIsMapMaximized((isMaximized) => !isMaximized)}
              unavailableFallback={mapFallback}
              locale={locale}
            >
              {/* over the map, so that no button moves under the pointer when it appears */}
              {isOffline && (
                <RealtimeWarning
                  className="absolute top-[12px] right-[68px] left-[12px] z-10 max-w-[560px] rounded-[10px] shadow-lg @max-[960px]:hidden"
                  onReconnect={reconnectRealtime}
                  locale={locale}
                />
              )}
            </AlertMap>
          </SafeErrorBoundary>

          {selectedChat && (
            <ChatIdProvider chatId={selectedChat.id}>
              <div
                className={cn(
                  'row-start-3 flex min-h-0 flex-col border-0 border-solid border-(--theme-elevation-150) @min-[960px]:col-start-3 @min-[960px]:row-start-2',
                  { '@min-[960px]:border-l': !isMapHidden },
                )}
              >
                <ChatManagementMessages
                  messages={messages}
                  currentUserId={currentUserId}
                  loading={loadingMessages}
                  locale={locale}
                  chatType={ChatType.EMERGENCY}
                  opening={<AlertReporterCard chatId={selectedChat.id} locale={locale} />}
                />
                {canHandle ? (
                  <ChatManagementInput
                    chatId={selectedChat.id}
                    recipient={alertShortNameOf(selectedChat)}
                    onSendMessage={sendMessage}
                    sending={sending}
                    disabled={selectedChat.status !== ChatStatus.OPEN}
                    locale={locale}
                  />
                ) : (
                  <ChatManagementNotice>{readOnlyText[locale]}</ChatManagementNotice>
                )}
              </div>
            </ChatIdProvider>
          )}
        </div>
      </div>
    </>
  );
};

/** The emergency alerts: a list, all of them on one map, and the chat of the selected one. */
export const AlertManagementView: React.FC = () => (
  <TRPCProvider>
    <ChatActionsProvider>
      <AlertManagementContent />
    </ChatActionsProvider>
  </TRPCProvider>
);

export default AlertManagementView;
