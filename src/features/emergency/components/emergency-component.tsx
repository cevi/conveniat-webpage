'use client';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { listRowClassName } from '@/components/ui/list-row';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { SectionLabel } from '@/components/ui/section-label';
import { EmergencyCardRow } from '@/features/emergency/components/emergency-card-row';
import { EmergencyCardsSkeleton } from '@/features/emergency/components/emergency-cards-skeleton';
import { CallCircle, EmergencyRowBody } from '@/features/emergency/components/emergency-row';
import { ConfirmationSlider } from '@/features/emergency/components/slide-to-confirm';
import type { CachedEmergencyCard } from '@/features/emergency/utils/emergency-sections';
import { sectionOf } from '@/features/emergency/utils/emergency-sections';
import { startPhoneCall } from '@/features/emergency/utils/start-phone-call';
import { EMERGENCY_CARD_SECTIONS } from '@/features/payload-cms/payload-cms/collections/emergency-card-sections';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { CHAT_PAGE_SIZE, SYSTEM_SENDER_ID } from '@/lib/chat-shared';
import {
  ChatMembershipPermission,
  ChatStatus,
  ChatType,
  MessageEventType,
} from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { queryAvailability } from '@/utils/query-availability';
import { cn } from '@/utils/tailwindcss-override';
import { AnimatePresence, motion } from 'framer-motion';
import { BriefcaseMedical, Phone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useEffect, useState } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const operationsCentreText: StaticTranslationString = {
  de: 'Einsatzzentrale',
  en: 'Operations centre',
  fr: 'Centrale d’intervention',
};

/** Names 112 while the number of the Einsatzzentrale is not known. */
const emergencyCallText: StaticTranslationString = {
  de: 'Notruf',
  en: 'Emergency call',
  fr: 'Appel d’urgence',
};

const callText: StaticTranslationString = {
  de: 'Anrufen',
  en: 'Call',
  fr: 'Appeler',
};

const noAlertsFound: StaticTranslationString = {
  de: 'Keine Notfallkarten gefunden',
  en: 'No emergency cards found',
  fr: 'Aucune carte d’urgence trouvée',
};

const alarmStillWorks: StaticTranslationString = {
  de: 'Im Notfall alarmierst du unten mit «Alarmieren» das Notfallteam.',
  en: 'In an emergency, slide “Alert” below to call the emergency team.',
  fr: 'En cas d’urgence, fais glisser « Alerter » ci-dessous pour appeler l’équipe d’urgence.',
};

const cardsLoadFailed: StaticTranslationString = {
  de: 'Die Notfallkarten konnten nicht geladen werden',
  en: 'The emergency cards could not be loaded',
  fr: 'Les cartes d’urgence n’ont pas pu être chargées',
};

const callStillWorks: StaticTranslationString = {
  de: 'Die Notfallkarten sind nicht geladen. Im Notfall rufst du unten direkt an.',
  en: 'The emergency cards are not loaded. In an emergency, call directly below.',
  fr: 'Les cartes d’urgence ne sont pas chargées. En cas d’urgence, appelle directement ci-dessous.',
};

const alarmText: StaticTranslationString = {
  de: 'Alarmieren',
  en: 'Alert',
  fr: 'Alerter',
};

const alarmConfirmedText: StaticTranslationString = {
  de: 'Alarm wurde ausgelöst',
  en: 'Alarm triggered',
  fr: 'Alerte déclenchée',
};

const alarmPendingText: StaticTranslationString = {
  de: 'Alarm wird ausgelöst...',
  en: 'Triggering alarm...',
  fr: "Déclenchement de l'alerte...",
};

const offlineCallText: StaticTranslationString = {
  de: 'Notfall anrufen',
  en: 'Call Emergency',
  fr: "Appeler l'urgence",
};

const offlineStatusText: StaticTranslationString = {
  de: 'Kein Netz – bitte anrufen',
  en: 'No network – please call',
  fr: 'Pas de réseau – appelle',
};

const unauthenticatedStatusText: StaticTranslationString = {
  de: 'Nicht angemeldet – bitte anrufen',
  en: 'Not signed in – please call',
  fr: 'Non connecté – appelle',
};

const errorStatusText: StaticTranslationString = {
  de: 'Alarm fehlgeschlagen – bitte anrufen',
  en: 'Alert failed – please call',
  fr: 'Échec de l’alerte – appelle',
};

export const EmergencyComponent: React.FC = () => {
  const trpc = useTRPC();
  // set when the alarm could not be sent; offline and logged out are read from their own state,
  // so the screen does not start with the call button and an error it then takes back
  const [showFallback, setShowFallback] = useState(false);
  // not `navigator.onLine` read while rendering: Node has a `navigator` without it, so the server
  // rendered the offline text and hydration failed
  const isOnline = useOnlineStatus();
  const locale = useCurrentLocale(i18nConfig) as Locale;

  const router = useRouter();
  const emergencyQuery = useMutation(trpc.emergency.newAlert.mutationOptions());
  const queryClient = useQueryClient();

  const status = useAuthStatus();

  // Fetch alert settings for offline caching and emergency number.
  // `refetchOnMount` keeps the cached value on screen while it is revalidated
  // in the background - without it the persisted cache was rendered instantly
  // but never updated again as long as the browser tab stayed alive.
  const { data: alertSettings } = useQuery(
    trpc.emergency.getAlertSettings.queryOptions(undefined, {
      refetchInterval: isOnline ? 1000 * 60 * 60 * 2 : false, // 2 hours when online
      refetchOnMount: true,
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60, // 1 minute
    }),
  );

  const cardsQuery = useQuery(
    trpc.emergency.getEmergencyCards.queryOptions(undefined, {
      // instant render from the persisted cache, refreshed in the background
      refetchOnMount: true,
      refetchOnWindowFocus: false,
      refetchInterval: isOnline ? 1000 * 60 * 10 : false, // 10 minutes when online
      staleTime: 1000 * 60, // 1 minute
    }),
  );

  const directAlertSettings = queryClient.getQueryData(trpc.emergency.getAlertSettings.queryKey());

  const settings = alertSettings ?? directAlertSettings;
  const operationsCentreNumber = settings?.emergencyPhoneNumber;
  const emergencyPhoneNumber = operationsCentreNumber ?? '112';
  const emergencyPhoneHref = phoneNumberToTelHref(emergencyPhoneNumber);
  const emergencyPhoneName = (
    operationsCentreNumber === undefined ? emergencyCallText : operationsCentreText
  )[locale];

  // Track online/offline status and auth status
  useEffect(() => {
    const updateStatus = (): void => {
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      // back online and logged in, a failed alarm may be tried again
      if (online && status === 'authenticated') setShowFallback(false);
    };

    // Initial check
    updateStatus();

    globalThis.addEventListener('online', updateStatus);
    globalThis.addEventListener('offline', updateStatus);

    return (): void => {
      globalThis.removeEventListener('online', updateStatus);
      globalThis.removeEventListener('offline', updateStatus);
    };
  }, [status]);

  const cards: CachedEmergencyCard[] = cardsQuery.data ?? [];

  const raiseAlarm = async (): Promise<void> => {
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (!online || status !== 'authenticated') {
      setShowFallback(true);
      throw new Error('Cannot trigger emergency alarm while offline or unauthenticated');
    }

    let location: GeolocationPosition | undefined;

    try {
      const locationPromise = new Promise<GeolocationPosition>((resolve, reject) => {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (!navigator.geolocation) {
          reject(new Error('Geolocation not supported'));
          return;
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 5000,
          maximumAge: 60_000,
        });
      });

      location = await locationPromise;
    } catch (error) {
      console.warn('Failed to get location (denied or timeout):', error);
    }

    try {
      const data = await emergencyQuery.mutateAsync({
        location: location?.toJSON() as GeolocationPosition | undefined,
      });

      console.log('Emergency alert triggered successfully:', data);

      if (!data.success) {
        setShowFallback(true);
        throw new Error('Emergency alert backend reported failure');
      }

      const createdChatId = data.chatId;

      if (typeof createdChatId === 'string' && createdChatId.length > 0) {
        queryClient.setQueryData(trpc.chat.chats.queryKey({}), (oldChats) => {
          if (!oldChats) return oldChats;
          if (oldChats.some((c) => c.id === createdChatId)) return oldChats;
          const newChatEntry = {
            id: createdChatId,
            name: 'ALARM',
            description: undefined,
            status: ChatStatus.OPEN,
            chatType: ChatType.EMERGENCY,
            lastMessage: {
              id: `msg-${crypto.randomUUID()}`,
              senderId: SYSTEM_SENDER_ID,
              messagePreview: {
                de: 'Notfall-Alarm ausgelöst',
                en: 'Emergency alert triggered',
                fr: "Alerte d'urgence déclenchée",
              },
              createdAt: new Date(),
              status: MessageEventType.STORED,
            },
            lastUpdate: new Date(),
            unreadCount: 0,
            messageCount: 0,
            userChatPermission: ChatMembershipPermission.ADMIN,
          };
          return [newChatEntry, ...oldChats];
        });

        // Prefetch new alert chat details & messages for offline availability
        void queryClient
          .query({
            ...trpc.chat.chatDetails.queryOptions({ chatId: createdChatId }),
            staleTime: 'static',
          })
          .catch(console.warn);
        void queryClient
          .infiniteQuery(
            trpc.chat.infiniteMessages.infiniteQueryOptions(
              { chatId: createdChatId, limit: CHAT_PAGE_SIZE, parentId: undefined },
              { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
            ),
          )
          .catch(console.warn);
      }

      // Refetch full chat list from server in background while online
      void queryClient.refetchQueries(trpc.chat.chats.pathFilter()).catch(console.warn);
      if (settings?.openChatAfterAlert !== false) router.push(data.redirectUrl);
    } catch (error) {
      console.error('Failed to trigger emergency alert:', error);
      setShowFallback(true);
      throw error;
    }
  };

  const handleAlarmTrigger = async (): Promise<void> => {
    try {
      await raiseAlarm();
    } finally {
      // after the alarm, which a phone may cut off once it leaves the app for the call; an alarm
      // that failed is all the more reason to call. 112 is only ever dialled by hand.
      if (settings?.callAfterAlert !== false && operationsCentreNumber !== undefined) {
        startPhoneCall(emergencyPhoneHref);
      }
    }
  };

  // while the session is still loading the slider shows: it falls back to the call button itself
  // if the user turns out not to be logged in
  const isLoggedOut = status === 'unauthenticated';
  const isFallbackActive = showFallback || !isOnline || isLoggedOut;

  // Determine fallback texts
  let fallbackMessage = offlineStatusText[locale];
  if (isOnline && isLoggedOut) {
    fallbackMessage = unauthenticatedStatusText[locale];
  } else if (isOnline && showFallback) {
    // Allows distinction for API errors if showFallback is true but online+authed
    fallbackMessage = errorStatusText[locale];
  }

  const renderCards = (): React.ReactNode => {
    const availability = queryAvailability(cardsQuery);
    if (availability === 'loading') return <EmergencyCardsSkeleton />;
    if (availability !== 'ready') {
      return (
        <QueryUnavailable
          query={cardsQuery}
          offlineDescription={callStillWorks[locale]}
          errorTitle={cardsLoadFailed[locale]}
          // the cards are only a guide; what stands below works without them
          errorDescription={(isFallbackActive ? callStillWorks : alarmStillWorks)[locale]}
          locale={locale}
        />
      );
    }

    if (cards.length === 0) {
      return (
        <EmptyState
          icon={BriefcaseMedical}
          title={noAlertsFound[locale]}
          // the cards are only a guide; the alarm below works without them
          description={alarmStillWorks[locale]}
        />
      );
    }

    return EMERGENCY_CARD_SECTIONS.map(({ value, label }) => {
      const sectionCards = cards.filter((card) => sectionOf(card) === value);
      if (sectionCards.length === 0) return;
      return (
        <section key={value} className={cn(value !== 'call' && 'mt-6')}>
          {/* the number at the top of the page already stands under this heading */}
          {value !== 'call' && <SectionLabel className="mb-2">{label[locale]}</SectionLabel>}
          <Card as="ul">
            {sectionCards.map((card) => (
              <EmergencyCardRow key={card.id} card={card} locale={locale} />
            ))}
          </Card>
        </section>
      );
    });
  };

  return (
    // the room at the end is for what stands fixed at the bottom
    <article className="mx-auto w-full max-w-2xl px-4 pt-4 pb-36">
      <SectionLabel className="relative z-21">
        {EMERGENCY_CARD_SECTIONS[0].label[locale]}
      </SectionLabel>
      {/* stays under the header at every scroll position, on a strip the rows disappear behind; the
          strip reaches up by as much as the website's logo hangs out of the header, over the label */}
      <div className="bg-page sticky top-[calc(var(--app-header-height)+var(--page-bar-height,0px)+var(--offline-banner-height,0px))] z-20 -mx-4 mt-[calc(var(--app-logo-overhang,0px)*-1)] px-4 pt-[calc(var(--app-logo-overhang,0px)+8px)] pb-2">
        <Card>
          {/* the whole row dials, so a shaking thumb hits it */}
          <a
            href={emergencyPhoneHref}
            aria-label={`${emergencyPhoneName}, ${emergencyPhoneNumber}: ${callText[locale]}`}
            className={cn(listRowClassName(), 'min-h-[62px] px-3.5')}
          >
            <EmergencyRowBody
              icon={Phone}
              tone="danger"
              title={emergencyPhoneName}
              sub={emergencyPhoneNumber}
            />
            <CallCircle tone="danger" />
          </a>
        </Card>
      </div>

      {renderCards()}

      <div
        className={cn(
          'fixed bottom-(--app-tab-bar-height) left-0 z-20 w-full select-none xl:left-(--app-content-left) xl:w-[calc(100%-var(--app-content-left))]',
          // the slider stands on the page, a line of text needs a ground of its own
          isFallbackActive && 'bg-page border-line border-t',
        )}
      >
        <AnimatePresence mode="popLayout">
          {isFallbackActive ? (
            <motion.div
              key="fallback"
              layout
              layoutId="emergency-toggle"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', bounce: 0.2, duration: 0.6 }}
              className="mx-auto w-full max-w-md space-y-2 p-4"
            >
              <p className="text-center text-[15px] font-semibold text-green-900">
                {fallbackMessage}
              </p>
              <a
                href={emergencyPhoneHref}
                className="flex h-16 w-full items-center justify-center rounded-full bg-red-600 text-lg font-bold text-white hover:bg-red-700"
              >
                {/* the number itself stands at the top, whatever the scroll position */}
                {offlineCallText[locale]}
              </a>
            </motion.div>
          ) : (
            <motion.div
              key="slider"
              layout
              layoutId="emergency-toggle"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', bounce: 0.2, duration: 0.6 }}
            >
              <ConfirmationSlider
                onConfirm={handleAlarmTrigger}
                text={alarmText[locale]}
                confirmedText={alarmConfirmedText[locale]}
                pendingText={alarmPendingText[locale]}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </article>
  );
};
