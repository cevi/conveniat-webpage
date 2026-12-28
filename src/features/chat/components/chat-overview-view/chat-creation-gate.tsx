'use client';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { CapabilityAction, CapabilitySubject } from '@/lib/capabilities/types';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { queryAvailability } from '@/utils/query-availability';
import { MessageSquareOff } from 'lucide-react';
import type React from 'react';

import { useQuery } from '@tanstack/react-query';

const chatCreationPausedText: StaticTranslationString = {
  de: 'Die Chat-Erstellung ist derzeit von Administratoren pausiert.',
  en: 'Chat creation is currently paused by administrators.',
  fr: 'La création de chat est actuellement suspendue par les administrateurs.',
};

const loadFailedText: StaticTranslationString = {
  de: 'Das konnte nicht geladen werden',
  en: 'This could not be loaded',
  fr: 'Le contenu n’a pas pu être chargé',
};

/** Shows the screens that start a chat only while admins have not paused chat creation. */
export const ChatCreationGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const capabilityQuery = useQuery(
    trpc.chat.checkCapability.queryOptions(
      {
        action: CapabilityAction.Create,
        subject: CapabilitySubject.Chat,
      },
      {
        staleTime: 1000 * 60 * 5,
        refetchOnWindowFocus: false,
        networkMode: 'offlineFirst',
      },
    ),
  );

  const availability = queryAvailability(capabilityQuery);
  if (availability === 'loading' || capabilityQuery.data === true) return <>{children}</>;

  return (
    <div className="bg-page flex min-h-[60dvh] items-center justify-center p-4">
      {availability === 'ready' ? (
        <EmptyState icon={MessageSquareOff} title={chatCreationPausedText[locale]} />
      ) : (
        <QueryUnavailable
          query={capabilityQuery}
          errorTitle={loadFailedText[locale]}
          locale={locale}
        />
      )}
    </div>
  );
};
