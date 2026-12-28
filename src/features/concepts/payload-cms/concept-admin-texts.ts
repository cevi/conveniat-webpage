import type { GuestLinkRefusal } from '@/features/concepts/payload-cms/concept-guest-link-endpoints';
import type { StaticTranslationString } from '@/types/types';

export const conceptOverviewTexts = {
  title: { de: 'Konzepte im Überblick', en: 'Concepts at a glance', fr: 'Concepts en bref' },
  intro: {
    de: 'Jede Konzept-Seite mit dem, was noch offen ist, und darunter die neusten Antworten und Kommentare.',
    en: 'Every concept page with what is still open, and the newest answers and comments below.',
    fr: 'Chaque page de concept avec ce qui est encore ouvert, puis les réponses et commentaires les plus récents.',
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
    de: 'Wer einen Link hat, liest die veröffentlichte Seite ohne Login, antwortet, kommentiert und kann den Text ändern. Entwürfe und andere Seiten sieht ein Gast nicht.',
    en: 'Whoever has a link reads the published page without a login, answers, comments and may change the text. A guest sees no drafts and no other pages.',
    fr: 'Qui a un lien lit la page publiée sans connexion, répond, commente et peut modifier le texte. Un invité ne voit ni brouillons ni autres pages.',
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
    de: 'Kopiere den Link jetzt, er wird nur dieses eine Mal angezeigt. Wer ihn hat, kommt auf die Seite.',
    en: 'Copy the link now, it is shown this once only. Whoever has it gets to the page.',
    fr: 'Copie le lien maintenant, il ne s’affiche qu’une fois. Qui l’a accède à la page.',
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
    de: 'Der Link öffnet die Seite sofort nicht mehr, auch nicht für Gäste, die sie gerade offen haben. Ihre Antworten bleiben.',
    en: 'The link stops opening the page at once, also for guests who have it open. Their answers stay.',
    fr: 'Le lien n’ouvre plus la page immédiatement, même pour les invités qui l’ont ouverte. Leurs réponses restent.',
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
