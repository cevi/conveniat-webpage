import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';
import type { StaticTranslationString } from '@/types/types';

type Weekday = NonNullable<NonNullable<CampMapAnnotation['openingHours']>[number]['day']>;

export const openingHoursText: StaticTranslationString = {
  de: 'Öffnungszeiten',
  en: 'Opening Hours',
  fr: "Heures d'ouverture",
};

export const dailyText: StaticTranslationString = {
  de: 'Täglich',
  en: 'Daily',
  fr: 'Tous les jours',
};

export const weekdayText: Record<Weekday, StaticTranslationString> = {
  monday: { de: 'Montag', en: 'Monday', fr: 'Lundi' },
  tuesday: { de: 'Dienstag', en: 'Tuesday', fr: 'Mardi' },
  wednesday: { de: 'Mittwoch', en: 'Wednesday', fr: 'Mercredi' },
  thursday: { de: 'Donnerstag', en: 'Thursday', fr: 'Jeudi' },
  friday: { de: 'Freitag', en: 'Friday', fr: 'Vendredi' },
  saturday: { de: 'Samstag', en: 'Saturday', fr: 'Samedi' },
  sunday: { de: 'Sonntag', en: 'Sunday', fr: 'Dimanche' },
};
