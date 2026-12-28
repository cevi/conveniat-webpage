'use client';
import { EmptyState } from '@/components/ui/empty-state';
import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { chatAvailability } from '@/features/chat/utils/chat-availability';
import type { Locale, StaticTranslationString } from '@/types/types';
import { UserX } from 'lucide-react';
import type React from 'react';

const noLongerMemberText: StaticTranslationString = {
  en: 'You are no longer in this chat',
  de: 'Du bist nicht mehr in diesem Chat',
  fr: 'Tu ne fais plus partie de ce chat',
};

const chatOfflineDescriptionText: StaticTranslationString = {
  en: 'You need to be online to see this chat.',
  de: 'Du musst online sein, um diesen Chat zu sehen.',
  fr: 'Vous devez être en ligne pour voir ce chat.',
};

const chatErrorTitleText: StaticTranslationString = {
  en: 'The chat could not be loaded',
  de: 'Der Chat konnte nicht geladen werden',
  fr: 'Le chat n’a pas pu être chargé',
};

/** What a chat and its details show instead of a chat they do not have, or one the user left. */
export const ChatQueryUnavailable: React.FC<{
  query: UnavailableQuery & Parameters<typeof chatAvailability>[0];
  locale: Locale;
}> = ({ query, locale }) =>
  chatAvailability(query) === 'notMember' ? (
    <EmptyState icon={UserX} title={noLongerMemberText[locale]} />
  ) : (
    <QueryUnavailable
      query={query}
      offlineDescription={chatOfflineDescriptionText[locale]}
      errorTitle={chatErrorTitleText[locale]}
      locale={locale}
    />
  );
