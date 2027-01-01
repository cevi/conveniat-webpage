import type { EnrolmentRefusal } from '@/features/payload-cms/payload-cms/endpoints/course-participants-manager';
import type { Locale, StaticTranslationString } from '@/types/types';

/** The collections whose entries people enrol in. */
export type CourseCollection = 'helper-shifts' | 'camp-schedule-entry';

export const participantsTexts = {
  title: { de: 'Angemeldete Personen', en: 'Enrolled people', fr: 'Personnes inscrites' },
  full: { de: 'voll', en: 'full', fr: 'complet' },
  cancelled: {
    de: 'Dieser Eintrag ist abgesagt, darum kann niemand mehr angemeldet werden.',
    en: 'This entry is cancelled, so nobody can be enrolled any more.',
    fr: 'Cette entrée est annulée, plus personne ne peut être inscrit.',
  },
  download: { de: 'Herunterladen', en: 'Download', fr: 'Télécharger' },
  loading: {
    de: 'Angemeldete Personen werden geladen…',
    en: 'Loading enrolled people…',
    fr: 'Chargement des personnes inscrites…',
  },
  loadFailed: {
    de: 'Die angemeldeten Personen konnten nicht geladen werden. Lade die Seite neu.',
    en: 'The enrolled people could not be loaded. Reload the page.',
    fr: 'Les personnes inscrites n’ont pas pu être chargées. Recharge la page.',
  },
  empty: { de: 'Noch niemand angemeldet', en: 'Nobody enrolled yet', fr: 'Personne d’inscrit' },
  emptyHint: {
    de: 'Wer sich in der App anmeldet, erscheint hier. Du kannst auch Personen von Hand anmelden.',
    en: 'Whoever enrols in the app appears here. You can also enrol people by hand.',
    fr: 'Les personnes qui s’inscrivent dans l’app apparaissent ici. Tu peux aussi inscrire des personnes à la main.',
  },
  filter: {
    de: 'Nach Name, Ceviname oder Hof suchen',
    en: 'Search by name, Ceviname or Hof',
    fr: 'Chercher par nom, nom Cevi ou Hof',
  },
  filterWithoutHof: {
    de: 'Nach Name oder Ceviname suchen',
    en: 'Search by name or Ceviname',
    fr: 'Chercher par nom ou nom Cevi',
  },
  noMatch: {
    de: 'Unter den Angemeldeten passt niemand zu dieser Suche.',
    en: 'Nobody who is enrolled matches this search.',
    fr: 'Aucune personne inscrite ne correspond à cette recherche.',
  },
  person: { de: 'Person', en: 'Person', fr: 'Personne' },
  hof: { de: 'Hof', en: 'Hof', fr: 'Hof' },
  quartier: { de: 'Quartier', en: 'Quartier', fr: 'Quartier' },
  ascending: { de: 'aufsteigend sortiert', en: 'sorted ascending', fr: 'tri croissant' },
  descending: { de: 'absteigend sortiert', en: 'sorted descending', fr: 'tri décroissant' },
  selectAll: { de: 'Alle auswählen', en: 'Select all', fr: 'Tout sélectionner' },
  clearSelection: {
    de: 'Auswahl aufheben',
    en: 'Clear selection',
    fr: 'Annuler la sélection',
  },
  unenrol: { de: 'Abmelden', en: 'Unenrol', fr: 'Désinscrire' },
  unenrolling: { de: 'Wird abgemeldet…', en: 'Unenrolling…', fr: 'Désinscription…' },
  enrolPeople: { de: 'Personen anmelden', en: 'Enrol people', fr: 'Inscrire des personnes' },
  people: { de: 'Personen', en: 'People', fr: 'Personnes' },
  searchPeople: { de: 'Name oder Ceviname', en: 'Name or Ceviname', fr: 'Nom ou nom Cevi' },
  typeToSearch: {
    de: 'Tippe einen Namen oder Cevinamen.',
    en: 'Type a name or Ceviname.',
    fr: 'Saisis un nom ou un nom Cevi.',
  },
  nobodyFound: { de: 'Niemand gefunden.', en: 'Nobody found.', fr: 'Personne trouvé.' },
  searchFailed: {
    de: 'Die Suche hat nicht geklappt. Versuche es nochmals.',
    en: 'The search did not work. Try again.',
    fr: 'La recherche n’a pas fonctionné. Réessaie.',
  },
  alreadyEnrolled: { de: 'schon angemeldet', en: 'already enrolled', fr: 'déjà inscrit' },
  enrolling: { de: 'Wird angemeldet…', en: 'Enrolling…', fr: 'Inscription…' },
  cancel: { de: 'Abbrechen', en: 'Cancel', fr: 'Annuler' },
  unknownName: { de: 'Unbekannt', en: 'Unknown', fr: 'Inconnu' },
} satisfies Record<string, StaticTranslationString>;

/** What the field with the number of places is called in each collection. */
const maximumLabels: Record<CourseCollection, StaticTranslationString> = {
  'helper-shifts': {
    de: 'Maximale Anzahl Helfende',
    en: 'Maximum Helpers',
    fr: 'Nombre maximum de helpers',
  },
  'camp-schedule-entry': {
    de: 'Maximale Teilnehmer',
    en: 'Maximum Participants',
    fr: 'Participants maximum',
  },
};

export const describeFull = (collection: CourseCollection, locale: Locale): string => {
  const field = maximumLabels[collection][locale];
  return {
    de: `Alle Plätze sind besetzt. Um noch jemanden anzumelden, melde zuerst eine Person ab oder erhöhe «${field}» und speichere.`,
    en: `All places are taken. To enrol somebody else, unenrol a person first or raise “${field}” and save.`,
    fr: `Toutes les places sont prises. Pour inscrire quelqu’un d’autre, désinscris d’abord une personne ou augmente « ${field} » et enregistre.`,
  }[locale];
};

const countPeople = (count: number, locale: Locale): string =>
  ({
    de: count === 1 ? '1 Person' : `${String(count)} Personen`,
    en: count === 1 ? '1 person' : `${String(count)} people`,
    fr: count === 1 ? '1 personne' : `${String(count)} personnes`,
  })[locale];

/** @param maximum the number of places; undefined when the entry takes any number of people */
export const describeOccupancy = (
  taken: number,
  maximum: number | undefined,
  locale: Locale,
): string => {
  if (maximum === undefined) {
    return {
      de: `${String(taken)} angemeldet, ohne Höchstzahl`,
      en: `${String(taken)} enrolled, no maximum`,
      fr: `${String(taken)} inscrits, sans maximum`,
    }[locale];
  }
  return {
    de: `${String(taken)} von ${String(maximum)} Plätzen besetzt`,
    en: `${String(taken)} of ${String(maximum)} places taken`,
    fr: `${String(taken)} places sur ${String(maximum)} occupées`,
  }[locale];
};

/** The line above the table: how many rows it shows, or how many of them are selected. */
export const describeRows = (
  { total, shown, selected }: { total: number; shown: number; selected: number },
  locale: Locale,
): string => {
  if (selected > 0) {
    return {
      de: `${String(selected)} ausgewählt`,
      en: `${String(selected)} selected`,
      fr: `${String(selected)} sélectionnée(s)`,
    }[locale];
  }
  if (shown === total) return countPeople(total, locale);
  return {
    de: `${String(shown)} von ${countPeople(total, locale)}`,
    en: `${String(shown)} of ${countPeople(total, locale)}`,
    fr: `${String(shown)} sur ${countPeople(total, locale)}`,
  }[locale];
};

export const describeFreePlaces = (free: number, selected: number, locale: Locale): string => {
  if (selected > free) {
    return {
      de: `Nur noch ${free === 1 ? '1 Platz' : `${String(free)} Plätze`} frei, aber ${String(selected)} Personen ausgewählt.`,
      en: `Only ${free === 1 ? '1 place' : `${String(free)} places`} left, but ${String(selected)} people selected.`,
      fr: `Plus que ${free === 1 ? '1 place libre' : `${String(free)} places libres`}, mais ${String(selected)} personnes sélectionnées.`,
    }[locale];
  }
  return {
    de: `Noch ${free === 1 ? '1 Platz' : `${String(free)} Plätze`} frei.`,
    en: `${free === 1 ? '1 place' : `${String(free)} places`} left.`,
    fr: `Encore ${free === 1 ? '1 place libre' : `${String(free)} places libres`}.`,
  }[locale];
};

export const enrolLabel = (count: number, locale: Locale): string =>
  count === 0
    ? { de: 'Anmelden', en: 'Enrol', fr: 'Inscrire' }[locale]
    : {
        de: `${countPeople(count, locale)} anmelden`,
        en: `Enrol ${countPeople(count, locale)}`,
        fr: `Inscrire ${countPeople(count, locale)}`,
      }[locale];

export const unenrolLabel = (count: number, locale: Locale): string =>
  ({
    de: `${countPeople(count, locale)} abmelden`,
    en: `Unenrol ${countPeople(count, locale)}`,
    fr: `Désinscrire ${countPeople(count, locale)}`,
  })[locale];

export const describeUnenrolment = (count: number, locale: Locale): string =>
  ({
    de:
      count === 1
        ? 'Der Platz wird sofort frei. Die Person wird nicht benachrichtigt.'
        : 'Die Plätze werden sofort frei. Die Personen werden nicht benachrichtigt.',
    en:
      count === 1
        ? 'The place is free at once. The person is not notified.'
        : 'The places are free at once. The people are not notified.',
    fr:
      count === 1
        ? 'La place est libérée tout de suite. La personne n’est pas avertie.'
        : 'Les places sont libérées tout de suite. Les personnes ne sont pas averties.',
  })[locale];

export const enrolledMessage = (count: number, locale: Locale): string =>
  ({
    de: `${countPeople(count, locale)} angemeldet`,
    en: `${countPeople(count, locale)} enrolled`,
    fr: `Inscription faite : ${countPeople(count, locale)}`,
  })[locale];

export const unenrolledMessage = (count: number, locale: Locale): string =>
  ({
    de: `${countPeople(count, locale)} abgemeldet`,
    en: `${countPeople(count, locale)} unenrolled`,
    fr: `Désinscription faite : ${countPeople(count, locale)}`,
  })[locale];

/** @param names the people who are still enrolled */
export const unenrolFailedMessage = (names: string[], locale: Locale): string =>
  ({
    de: `Abmelden hat nicht geklappt: ${names.join(', ')}. Versuche es nochmals.`,
    en: `Unenrolling did not work: ${names.join(', ')}. Try again.`,
    fr: `La désinscription n’a pas fonctionné : ${names.join(', ')}. Réessaie.`,
  })[locale];

/** Why somebody was not enrolled, as a sentence that names them. */
export const refusalMessage = (
  name: string,
  reason: EnrolmentRefusal | 'failed',
  conflict: string,
  locale: Locale,
): string => {
  const messages: Record<EnrolmentRefusal | 'failed', StaticTranslationString> = {
    cancelled: {
      de: `${name}: Dieser Eintrag ist abgesagt.`,
      en: `${name}: this entry is cancelled.`,
      fr: `${name} : cette entrée est annulée.`,
    },
    full: {
      de: `${name}: Es ist kein Platz mehr frei.`,
      en: `${name}: there is no place left.`,
      fr: `${name} : il n’y a plus de place.`,
    },
    shift_conflict: {
      de: `${name} ist zu dieser Zeit schon im Schichteinsatz «${conflict}» angemeldet.`,
      en: `${name} is already enrolled in the shift “${conflict}” at that time.`,
      fr: `${name} est déjà inscrit·e au service « ${conflict} » à ce moment-là.`,
    },
    programme_conflict: {
      de: `${name} ist zu dieser Zeit schon im Programmblock «${conflict}» angemeldet.`,
      en: `${name} is already enrolled in the programme block “${conflict}” at that time.`,
      fr: `${name} est déjà inscrit·e au bloc de programme « ${conflict} » à ce moment-là.`,
    },
    failed: {
      de: `${name} konnte nicht angemeldet werden. Versuche es nochmals.`,
      en: `${name} could not be enrolled. Try again.`,
      fr: `${name} n’a pas pu être inscrit·e. Réessaie.`,
    },
  };
  return messages[reason][locale];
};
