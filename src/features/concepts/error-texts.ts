import type { ErrorTexts } from '@/utils/user-error-message';

/** Why something on a concept page was refused. */
export const conceptErrorTexts = {
  noAccess: {
    de: 'Du hast keinen Zugriff mehr auf diese Seite. Dein Text bleibt hier stehen: kopiere ihn, bevor du die Seite neu lädst.',
    en: 'You no longer have access to this page. Your text stays here: copy it before you reload.',
    fr: 'Tu n’as plus accès à cette page. Ton texte reste ici : copie-le avant de recharger.',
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
  tooMany: {
    de: 'Das waren viele Einträge auf einmal. Warte kurz und versuche es nochmals.',
    en: 'That was a lot at once. Wait a moment and try again.',
    fr: 'Cela fait beaucoup d’un coup. Attends un moment et réessaie.',
  },
} as const satisfies ErrorTexts;
