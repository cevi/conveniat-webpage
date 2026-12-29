import type { ErrorTexts } from '@/utils/user-error-message';

/** Why something on a concept page was refused. */
export const conceptErrorTexts = {
  noAccess: {
    de: 'Du hast keinen Zugriff mehr auf diese Seite. Kopiere deinen Text, bevor du neu lädst.',
    en: 'You no longer have access to this page. Copy your text before you reload.',
    fr: 'Tu n’as plus accès à cette page. Copie ton texte avant de recharger.',
  },
  closed: {
    de: 'Das wurde inzwischen als geklärt markiert. Dein Text ist nicht gespeichert.',
    en: 'This has been marked as settled in the meantime. Your text is not saved.',
    fr: 'Ce point a été marqué comme réglé entre-temps. Ton texte n’est pas enregistré.',
  },
  gone: {
    de: 'Das gibt es auf der aktuellen Version der Seite nicht mehr. Lade die Seite neu.',
    en: 'This is no longer on the current version of the page. Reload the page.',
    fr: 'Cela n’existe plus dans la version actuelle de la page. Recharge la page.',
  },
  entryGone: {
    de: 'Dieser Eintrag wurde inzwischen gelöscht.',
    en: 'This entry has been deleted in the meantime.',
    fr: 'Cette contribution a été supprimée entre-temps.',
  },
  nameMissing: {
    de: 'Gib zuerst deinen Vor- und Nachnamen an.',
    en: 'Enter your first and last name first.',
    fr: 'Indique d’abord ton prénom et ton nom.',
  },
  textLocked: {
    de: 'Der Text dieser Seite ist abgeschlossen. Schreib stattdessen einen Kommentar oder eine Antwort.',
    en: 'The text of this page is final. Write a comment or an answer instead.',
    fr: 'Le texte de cette page est définitif. Écris plutôt un commentaire ou une réponse.',
  },
  badText: {
    de: 'Text konnte nicht gespeichert werden. Titel dürfen nicht leer sein, und «:::», HTML und eingefügte Bilder sind nicht erlaubt.',
    en: 'Could not save the text. Titles cannot be empty, and “:::”, HTML and pasted pictures are not allowed.',
    fr: 'Impossible d’enregistrer le texte. Les titres ne peuvent pas être vides, et « ::: », le HTML et les images collées ne sont pas autorisés.',
  },
  badSource: {
    de: 'Eine Quelle braucht einen Titel, und ihre Adresse muss mit https:// beginnen und ohne Leerzeichen sein.',
    en: 'A source needs a title, and its address has to start with https:// and have no spaces.',
    fr: 'Une source a besoin d’un titre, et son adresse doit commencer par https:// et ne pas contenir d’espaces.',
  },
  notRestorable: {
    de: 'Dieser Stand lässt sich nicht wiederherstellen: Ein Bild davon fehlt, oder eine Frage daraus steht heute in einem anderen Thema. Stelle im zweiten Fall die ganze Seite wieder her.',
    en: 'This state cannot be restored: one of its pictures is missing, or one of its questions is in another topic today. In that case, restore the whole page.',
    fr: 'Impossible de rétablir cet état : une de ses images manque, ou une de ses questions se trouve aujourd’hui dans un autre thème. Dans ce cas, rétablis toute la page.',
  },
  busy: {
    de: 'Gerade schreiben viele an dieser Seite. Dein Text wird gleich nochmals gesendet.',
    en: 'Many people are writing on this page right now. Your text is sent again in a moment.',
    fr: 'Beaucoup de personnes écrivent sur cette page en ce moment. Ton texte sera renvoyé dans un instant.',
  },
  tooMany: {
    de: 'Das waren viele Einträge auf einmal. Warte kurz und versuche es nochmals.',
    en: 'That was a lot at once. Wait a moment and try again.',
    fr: 'Cela fait beaucoup d’un coup. Attends un moment et réessaie.',
  },
} as const satisfies ErrorTexts;
