import type { Locale, StaticTranslationString } from '@/types/types';

/** What "Mein Hof" says, shared by its parts. */
export const hofShiftsTexts = {
  openTitle: {
    de: 'Noch {n} Einsätze offen',
    en: '{n} shifts still open',
    fr: 'Encore {n} services à pourvoir',
  },
  openTitleOne: {
    de: 'Noch 1 Einsatz offen',
    en: '1 shift still open',
    fr: 'Encore 1 service à pourvoir',
  },
  allFilled: {
    de: 'Alle Einsätze besetzt',
    en: 'All shifts filled',
    fr: 'Tous les services sont assurés',
  },
  duty: {
    de: 'So viele Einsätze muss dein Hof pro Tag übernehmen. Zwei Einsätze einer Person zählen doppelt.',
    en: 'This is how many shifts your Hof has to take on per day. Two shifts of one person count twice.',
    fr: 'C’est le nombre de services que ton Hof doit assurer par jour. Deux services d’une même personne comptent deux fois.',
  },
  byDay: { de: 'Nach Tag', en: 'By day', fr: 'Par jour' },
  byPerson: { de: 'Nach Person', en: 'By person', fr: 'Par personne' },
  today: { de: 'Heute, {day}', en: 'Today, {day}', fr: 'Aujourd’hui, {day}' },
  nextDays: { de: 'Nächste Tage', en: 'Next days', fr: 'Prochains jours' },
  pastDays: { de: 'Vergangene Tage', en: 'Past days', fr: 'Jours passés' },
  ofQuota: { de: '{done} von {quota}', en: '{done} of {quota}', fr: '{done} sur {quota}' },
  enrolledOnly: { de: '{done} angemeldet', en: '{done} enrolled', fr: '{done} inscrits' },
  open: { de: '{n} offen', en: '{n} open', fr: '{n} à pourvoir' },
  reached: { de: 'erreicht', en: 'reached', fr: 'atteint' },
  surplus: { de: '{n} mehr', en: '{n} extra', fr: '{n} de plus' },
  enrolled: { de: 'Angemeldet', en: 'Enrolled', fr: 'Inscrits' },
  present: { de: 'Da', en: 'There', fr: 'Présent' },
  absent: { de: 'Fehlt', en: 'Missing', fr: 'Absent' },
  noOne: {
    de: 'Noch niemand aus deinem Hof angemeldet.',
    en: 'Nobody from your Hof enrolled yet.',
    fr: 'Personne de ton Hof n’est encore inscrit.',
  },
  placesHere: { de: 'Hier hat es noch Platz', en: 'Places left here', fr: 'Places libres ici' },
  placesLeft: { de: '{n} Plätze frei', en: '{n} places left', fr: '{n} places libres' },
  onePlaceLeft: { de: '1 Platz frei', en: '1 place left', fr: '1 place libre' },
  withoutShift: { de: 'Noch ohne Einsatz', en: 'No shift yet', fr: 'Encore sans service' },
  withoutShiftHint: {
    de: 'Leitende, die für das Lager deines Hofs angemeldet sind.',
    en: 'Leaders registered for the camp of your Hof.',
    fr: 'Responsables inscrits au camp de ton Hof.',
  },
  shiftCount: { de: '{n} Einsätze', en: '{n} shifts', fr: '{n} services' },
  oneShift: { de: '1 Einsatz', en: '1 shift', fr: '1 service' },
  remind: { de: 'Hof erinnern', en: 'Remind the Hof', fr: 'Rappeler au Hof' },
  remindDay: { de: 'Nur diesen Tag teilen', en: 'Share this day only', fr: 'Partager ce jour' },
  copied: { de: 'Nachricht kopiert', en: 'Message copied', fr: 'Message copié' },
  remindIntro: {
    de: '{hof} muss noch Schichteinsätze übernehmen:',
    en: '{hof} still has to take on shifts:',
    fr: '{hof} doit encore assurer des services :',
  },
  remindLine: { de: '{day}: noch {n}', en: '{day}: {n} more', fr: '{day} : encore {n}' },
  remindOutro: {
    de: 'Melde dich in der App unter Schichteinsätze an:',
    en: 'Enrol in the app under Schichteinsätze:',
    fr: 'Inscris-toi dans l’app sous Schichteinsätze :',
  },
  emptyTitle: {
    de: 'Noch keine Schichteinsätze für deinen Hof',
    en: 'No shifts for your Hof yet',
    fr: 'Pas encore de services pour ton Hof',
  },
  emptyHint: {
    de: 'Sobald der Helferpool ein Kontingent setzt oder sich jemand aus deinem Hof anmeldet, siehst du es hier.',
    en: 'As soon as the Helferpool sets a quota or someone from your Hof enrols, you see it here.',
    fr: 'Dès que le Helferpool fixe un quota ou que quelqu’un de ton Hof s’inscrit, tu le vois ici.',
  },
} satisfies Record<string, StaticTranslationString>;

/** Puts the values into the `{…}` places of a text. */
export const fill = (text: string, values: Record<string, string | number>): string =>
  Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
    text,
  );

/** The parts of a camp day, `YYYY-MM-DD`: "Mo", "26.07." */
export const dayParts = (
  locale: Locale,
  day: string,
  weekday: 'short' | 'long' = 'short',
): { weekday: string; date: string } => {
  const date = new Date(`${day}T12:00:00Z`);
  return {
    weekday: new Intl.DateTimeFormat(`${locale}-CH`, { weekday, timeZone: 'UTC' })
      .format(date)
      .replace('.', ''),
    date: new Intl.DateTimeFormat(`${locale}-CH`, {
      day: '2-digit',
      month: '2-digit',
      timeZone: 'UTC',
    }).format(date),
  };
};

/** "Mo 26.07." */
export const dayLabel = (locale: Locale, day: string): string => {
  const { weekday, date } = dayParts(locale, day);
  return `${weekday} ${date}`;
};
