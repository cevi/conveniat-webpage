import type { EmergencyCardDto } from '@/features/emergency/api/emergency-card-dto';
import { toEmergencyCardDto } from '@/features/emergency/api/emergency-card-dto';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { PUBLISHED_IN_LOCALE } from '@/features/payload-cms/payload-cms/utils/published-in-locale';
import type { EmergencyCard } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import config from '@payload-config';
import { getPayload } from 'payload';

/** The published emergency cards in the order of the page, in German where a language lacks one. */
export const findEmergencyCards = async (locale: Locale): Promise<EmergencyCardDto[]> => {
  const payloadAPI = await getPayload({ config });
  const findPublishedIn = async (language: Locale): Promise<EmergencyCard[]> => {
    const { docs } = await payloadAPI.find({
      collection: 'emergency-cards',
      limit: 100,
      depth: 1, // populates the documents and images, which is all the card renders
      locale: language,
      // for the PDFs and the names of the numbers, which a language may lack; a card published in
      // a language has its texts in it
      fallbackLocale: LOCALE.DE,
      draft: false,
      // Documents carry their own permissions. Without this the local API populates every
      // linked document, and a restricted one would show up on the card for everybody.
      overrideAccess: false,
      where: PUBLISHED_IN_LOCALE,
    });
    return docs;
  };
  // a card that is not published in the reader's language is shown in German
  const [german, translated] = await Promise.all([
    findPublishedIn(LOCALE.DE),
    locale === LOCALE.DE ? [] : findPublishedIn(locale),
  ]);
  const translatedIds = new Set(translated.map((card) => card.id));
  // Sorted here and not in the query: Payload fills in the default order of a card that has none
  // stored, while MongoDB would put that card before all others. Ties are newest first.
  return [...translated, ...german.filter((card) => !translatedIds.has(card.id))]
    .toSorted(
      (first, second) =>
        first.order - second.order || second.createdAt.localeCompare(first.createdAt),
    )
    .map((card) => toEmergencyCardDto(card));
};
