'use client';
import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import type { Locale, StaticTranslationString } from '@/types/types';
import type React from 'react';

const contactsErrorTitleText: StaticTranslationString = {
  de: 'Deine Kontakte konnten nicht geladen werden',
  en: 'Your contacts could not be loaded',
  fr: 'Tes contacts n’ont pas pu être chargés',
};

const contactsOfflineDescriptionText: StaticTranslationString = {
  de: 'Deine Kontakte laden, sobald du wieder Empfang hast.',
  en: 'Your contacts load as soon as you have signal again.',
  fr: 'Tes contacts se chargent dès que tu as de nouveau du réseau.',
};

/** In place of the contacts to choose from, while they are neither there nor on their way. */
export const ContactsUnavailable: React.FC<{ query: UnavailableQuery; locale: Locale }> = ({
  query,
  locale,
}) => (
  <QueryUnavailable
    query={query}
    offlineDescription={contactsOfflineDescriptionText[locale]}
    errorTitle={contactsErrorTitleText[locale]}
    locale={locale}
  />
);
