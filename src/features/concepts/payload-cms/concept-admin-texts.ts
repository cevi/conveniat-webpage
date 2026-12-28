import type { GuestLinkRefusal } from '@/features/concepts/payload-cms/concept-guest-link-endpoints';
import type { StaticTranslationString } from '@/types/types';

export const conceptOverviewTexts = {
  title: { de: 'Konzepte im Überblick', en: 'Concepts at a glance', fr: 'Concepts en bref' },
  intro: {
    de: 'Offene Punkte pro Konzept-Seite und die neusten Rückmeldungen.',
    en: 'Open items per concept page and the latest feedback.',
    fr: 'Points ouverts par page de concept et derniers retours.',
  },
  pages: { de: 'Seiten', en: 'Pages', fr: 'Pages' },
  newPage: { de: 'Neue Konzept-Seite', en: 'New concept page', fr: 'Nouvelle page de concept' },
  page: { de: 'Seite', en: 'Page', fr: 'Page' },
  audience: { de: 'Wer sie sieht', en: 'Who sees it', fr: 'Qui la voit' },
  onlyAdmins: { de: 'Nur Admins', en: 'Admins only', fr: 'Admins seulement' },
  openTasks: { de: 'Offene Aufgaben', en: 'Open tasks', fr: 'Tâches ouvertes' },
  openQuestions: { de: 'Offene Fragen', en: 'Open questions', fr: 'Questions ouvertes' },
  lastEntry: { de: 'Letzte Antwort', en: 'Last answer', fr: 'Dernière réponse' },
  ofTotal: { de: '{open} von {total}', en: '{open} of {total}', fr: '{open} sur {total}' },
  unpublished: { de: 'Nicht veröffentlicht', en: 'Not published', fr: 'Non publié' },
  noPages: {
    de: 'Es gibt noch keine Konzept-Seite. Lege eine an oder lass Claude Code eine schreiben.',
    en: 'There is no concept page yet. Create one or have Claude Code write one.',
    fr: 'Il n’y a pas encore de page de concept. Crées-en une ou demande à Claude Code d’en écrire une.',
  },
  newest: { de: 'Neuste Antworten', en: 'Newest answers', fr: 'Réponses les plus récentes' },
  time: { de: 'Zeit', en: 'Time', fr: 'Heure' },
  person: { de: 'Person', en: 'Person', fr: 'Personne' },
  about: { de: 'Wozu', en: 'About', fr: 'À propos de' },
  text: { de: 'Text', en: 'Text', fr: 'Texte' },
  passage: { de: 'Text «{quote}»', en: 'Text “{quote}”', fr: 'Texte « {quote} »' },
  picture: { de: 'Bild «{caption}»', en: 'Picture “{caption}”', fr: 'Image « {caption} »' },
  noEntries: {
    de: 'Noch hat niemand geantwortet.',
    en: 'Nobody has answered yet.',
    fr: 'Personne n’a encore répondu.',
  },
} as const satisfies Record<string, StaticTranslationString>;

export const guestLinkTexts = {
  title: { de: 'Gast-Links', en: 'Guest links', fr: 'Liens invités' },
  intro: {
    de: 'Mit einem Gast-Link lässt sich die veröffentlichte Seite ohne Login lesen, kommentieren und bearbeiten. Entwürfe und andere Seiten bleiben unsichtbar.',
    en: 'A guest link lets people read, comment on and edit the published page without logging in. Drafts and other pages stay hidden.',
    fr: 'Un lien invité permet de lire, commenter et modifier la page publiée sans connexion. Les brouillons et les autres pages restent cachés.',
  },
  saveFirst: {
    de: 'Speichere die Seite, dann kannst du sie mit Gästen teilen.',
    en: 'Save the page first, then you can share it with guests.',
    fr: 'Enregistre d’abord la page, tu pourras ensuite la partager avec des invités.',
  },
  empty: {
    de: 'Noch kein Gast-Link. Die Seite sehen nur die Rollen in der Seitenleiste.',
    en: 'No guest link yet. Only the roles in the sidebar see the page.',
    fr: 'Pas encore de lien invité. Seuls les rôles de la barre latérale voient la page.',
  },
  add: { de: 'Gast-Link erstellen', en: 'Create guest link', fr: 'Créer un lien invité' },
  label: { de: 'Für wen', en: 'For whom', fr: 'Pour qui' },
  labelHint: {
    de: 'Nur ihr seht das, z.B. «Samariterverein».',
    en: 'Only you see this, e.g. “Samariterverein”.',
    fr: 'Vous seuls le voyez, p. ex. « Samariterverein ».',
  },
  expires: { de: 'Gültig bis', en: 'Valid until', fr: 'Valable jusqu’au' },
  expiresHint: {
    de: 'Der Link gilt bis zum Ende dieses Tages, höchstens ein Jahr.',
    en: 'The link works until the end of that day, one year at most.',
    fr: 'Le lien fonctionne jusqu’à la fin de ce jour, un an au maximum.',
  },
  showAnswers: {
    de: 'Gäste sehen die Antworten der anderen',
    en: 'Guests see the answers of others',
    fr: 'Les invités voient les réponses des autres',
  },
  seesAll: { de: 'Alle', en: 'All', fr: 'Toutes' },
  seesOwn: { de: 'Nur eigene', en: 'Own only', fr: 'Les siennes' },
  answers: { de: 'Sieht Antworten', en: 'Sees answers', fr: 'Voit les réponses' },
  lastUsed: { de: 'Zuletzt benutzt', en: 'Last used', fr: 'Dernière utilisation' },
  state: { de: 'Status', en: 'State', fr: 'Statut' },
  active: { de: 'Aktiv', en: 'Active', fr: 'Actif' },
  expired: { de: 'Abgelaufen', en: 'Expired', fr: 'Expiré' },
  revoked: { de: 'Widerrufen', en: 'Revoked', fr: 'Révoqué' },
  create: { de: 'Erstellen', en: 'Create', fr: 'Créer' },
  cancel: { de: 'Abbrechen', en: 'Cancel', fr: 'Annuler' },
  done: { de: 'Fertig', en: 'Done', fr: 'Terminé' },
  created: {
    de: 'Der Link für «{label}»',
    en: 'The link for “{label}”',
    fr: 'Le lien pour « {label} »',
  },
  onlyOnce: {
    de: 'Kopiere den Link jetzt. Er wird nur einmal angezeigt.',
    en: 'Copy the link now. It is only shown once.',
    fr: 'Copie le lien maintenant. Il ne s’affiche qu’une fois.',
  },
  copy: { de: 'Link kopieren', en: 'Copy link', fr: 'Copier le lien' },
  copied: { de: 'Link kopiert', en: 'Link copied', fr: 'Lien copié' },
  revoke: { de: 'Widerrufen', en: 'Revoke', fr: 'Révoquer' },
  revoking: { de: 'Wird widerrufen …', en: 'Revoking …', fr: 'Révocation …' },
  revokeTitle: {
    de: 'Link für «{label}» widerrufen?',
    en: 'Revoke the link for “{label}”?',
    fr: 'Révoquer le lien pour « {label} » ?',
  },
  revokeMessage: {
    de: 'Der Link wird sofort ungültig, auch für Gäste, die die Seite gerade offen haben. Bisherige Antworten bleiben erhalten.',
    en: 'The link stops working immediately, even for guests who have the page open. Existing answers stay.',
    fr: 'Le lien cesse de fonctionner immédiatement, même pour les invités qui ont la page ouverte. Les réponses existantes restent.',
  },
  wasRevoked: { de: 'Link widerrufen', en: 'Link revoked', fr: 'Lien révoqué' },
} as const satisfies Record<string, StaticTranslationString>;

export const guestLinkRefusalTexts: Record<GuestLinkRefusal | 'failed', StaticTranslationString> = {
  forbidden: {
    de: 'Nur Full Admins können Gast-Links verwalten.',
    en: 'Only full admins may manage guest links.',
    fr: 'Seuls les full admins peuvent gérer les liens invités.',
  },
  invalid: {
    de: 'Diese Angaben gehen nicht. Lade die Seite neu und versuche es nochmals.',
    en: 'These details do not work. Reload the page and try again.',
    fr: 'Ces indications ne conviennent pas. Recharge la page et réessaie.',
  },
  unknownPage: {
    de: 'Diese Seite gibt es nicht mehr.',
    en: 'This page no longer exists.',
    fr: 'Cette page n’existe plus.',
  },
  badExpiry: {
    de: 'Das Datum muss in der Zukunft liegen, höchstens ein Jahr.',
    en: 'The date has to be in the future, one year at most.',
    fr: 'La date doit être dans le futur, un an au maximum.',
  },
  failed: {
    de: 'Das hat nicht geklappt. Versuche es nochmals.',
    en: 'That did not work. Try again.',
    fr: 'Cela n’a pas fonctionné. Réessaie.',
  },
};
