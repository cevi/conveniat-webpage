import type { StaticTranslationString } from '@/types/types';

/**
 * What the chat routers tell a user when they refuse a call, by reason. The routers throw the
 * reason with `chatError`, and the components translate it with `userErrorMessage`. `{min}` and
 * `{max}` are filled in from the error's params. Shared, because other features call chat
 * procedures too.
 */
export const chatErrorTexts = {
  editWindowOver: {
    de: 'Ändern geht nur in den ersten 24 Stunden nach dem Senden.',
    en: 'You can only change a message in the first 24 hours after sending.',
    fr: 'Un message ne peut être modifié que pendant les 24 heures qui suivent l’envoi.',
  },
  messageGone: {
    de: 'Diese Nachricht gibt es nicht mehr.',
    en: 'This message no longer exists.',
    fr: "Ce message n'existe plus.",
  },
  callsDisabled: {
    de: 'Anrufe sind gerade ausgeschaltet.',
    en: 'Calls are switched off right now.',
    fr: 'Les appels sont désactivés pour le moment.',
  },
  callsNotInThisChat: {
    de: 'In diesem Chat sind keine Anrufe möglich.',
    en: 'Calls are not possible in this chat.',
    fr: 'Les appels ne sont pas possibles dans ce chat.',
  },
  tooManyCalls: {
    de: 'Du hast gerade sehr viele Anrufe gestartet. Versuche es in ein paar Minuten nochmals.',
    en: 'You started a lot of calls just now. Please try again in a few minutes.',
    fr: 'Tu as lancé beaucoup d’appels à l’instant. Réessaie dans quelques minutes.',
  },
  messagingDisabled: {
    de: 'Nachrichten sind gerade ausgeschaltet. Versuche es später nochmals.',
    en: 'Messaging is switched off right now. Please try again later.',
    fr: 'Les messages sont désactivés pour le moment. Réessaie plus tard.',
  },
  chatArchived: {
    de: 'Dieser Chat ist geschlossen. Du kannst keine Nachrichten mehr senden.',
    en: 'This chat is closed. You cannot send messages any more.',
    fr: 'Ce chat est fermé. Tu ne peux plus envoyer de messages.',
  },
  chatClosed: {
    de: 'Dieser Chat wurde geschlossen. Du kannst keine Nachrichten mehr senden.',
    en: 'This chat has been closed. You cannot send messages any more.',
    fr: 'Ce chat a été fermé. Tu ne peux plus envoyer de messages.',
  },
  alertClosed: {
    de: 'Dieser Alarm ist abgeschlossen. Öffne ihn wieder, um zu schreiben.',
    en: 'This alert is closed. Reopen it to write.',
    fr: 'Cette alerte est close. Rouvre-la pour écrire.',
  },
  alertClosedForNewMembers: {
    de: 'Dieser Alarm ist abgeschlossen. Öffne ihn wieder, um jemanden hinzuzufügen.',
    en: 'This alert is closed. Reopen it to add somebody.',
    fr: 'Cette alerte est close. Rouvre-la pour ajouter quelqu’un.',
  },
  cannotHideAnnouncement: {
    de: 'Ankündigungen können nicht ausgeblendet werden. Du kannst sie stummschalten.',
    en: 'Announcements cannot be hidden. You can mute them instead.',
    fr: 'Les annonces ne peuvent pas être masquées. Tu peux les mettre en sourdine.',
  },
  cannotHideOpenEmergency: {
    de: 'Offene Notfall-Chats können nicht ausgeblendet werden.',
    en: 'Open emergency chats cannot be hidden.',
    fr: 'Les chats d’urgence ouverts ne peuvent pas être masqués.',
  },
  cannotMuteHelpChat: {
    de: 'Notfall-Chats können nicht stummgeschaltet werden.',
    en: 'Emergency chats cannot be muted.',
    fr: 'Les chats d’urgence ne peuvent pas être mis en sourdine.',
  },
  cannotCloseChat: {
    de: 'Nur Admins und Besitzer/-innen können eine Gruppe für alle schliessen.',
    en: 'Only admins and owners can close a group for everyone.',
    fr: 'Seuls les admins et propriétaires peuvent fermer un groupe pour tout le monde.',
  },
  chatAlreadyClosed: {
    de: 'Dieser Chat ist bereits geschlossen.',
    en: 'This chat is already closed.',
    fr: 'Ce chat est déjà fermé.',
  },
  cannotLeaveChat: {
    de: 'Dieser Chat kann nicht verlassen werden.',
    en: 'This chat cannot be left.',
    fr: 'Ce chat ne peut pas être quitté.',
  },
  noGroupSuccessor: {
    de: 'Niemand sonst in dieser Gruppe kann sie übernehmen. Schliesse den Chat stattdessen für alle.',
    en: 'Nobody else in this group can take it over. Close the chat for everyone instead.',
    fr: 'Personne d’autre dans ce groupe ne peut le reprendre. Ferme-le plutôt pour tout le monde.',
  },
  tooManyChanges: {
    de: 'Du hast in kurzer Zeit sehr viel geändert. Warte einen Moment.',
    en: 'You changed a lot in a short time. Wait a moment.',
    fr: 'Tu as beaucoup modifié en peu de temps. Attends un instant.',
  },
  imagesDisabled: {
    de: 'In diesem Chat können keine Bilder gesendet werden.',
    en: 'Images cannot be sent in this chat.',
    fr: 'Impossible d’envoyer des images dans ce chat.',
  },
  chatNameTooShort: {
    de: 'Der Chat-Name braucht mindestens {min} Zeichen.',
    en: 'The chat name needs at least {min} characters.',
    fr: 'Le nom du chat doit compter au moins {min} caractères.',
  },
  chatNameTooLong: {
    de: 'Der Chat-Name darf höchstens {max} Zeichen lang sein.',
    en: 'The chat name may be at most {max} characters long.',
    fr: 'Le nom du chat ne doit pas dépasser {max} caractères.',
  },
  groupTooLarge: {
    de: 'Eine Gruppe hat höchstens {max} Mitglieder.',
    en: 'A group can have at most {max} members.',
    fr: 'Un groupe compte au plus {max} membres.',
  },
  tooManyReactions: {
    de: 'Du kannst auf eine Nachricht mit höchstens {max} verschiedenen Emojis reagieren.',
    en: 'You can react to a message with at most {max} different emojis.',
    fr: 'Tu peux réagir à un message avec au plus {max} emojis différents.',
  },
  privateChat: {
    de: 'In einen privaten Chat kann niemand hinzugefügt werden. Erstelle stattdessen eine Gruppe.',
    en: 'Nobody can be added to a private chat. Create a group instead.',
    fr: 'Personne ne peut être ajouté à un chat privé. Crée plutôt un groupe.',
  },
  notAContact: {
    de: 'Du kannst nur mit deinen Kontakten einen Chat starten.',
    en: 'You can only start a chat with your contacts.',
    fr: 'Tu ne peux démarrer un chat qu’avec tes contacts.',
  },
  threadGone: {
    de: 'Die Nachricht, auf die du im Thread antwortest, gibt es nicht mehr.',
    en: 'The message you are replying to in this thread no longer exists.',
    fr: 'Le message auquel tu réponds dans ce fil n’existe plus.',
  },
  tooManyMessages: {
    de: 'Du sendest zu viele Nachrichten. Warte einen Moment, sie werden danach gesendet.',
    en: 'You are sending too many messages. Wait a moment, they will be sent afterwards.',
    fr: 'Tu envoies trop de messages. Attends un instant, ils seront envoyés ensuite.',
  },
  tooManyAnswers: {
    de: 'Du sendest zu viele Nachrichten. Warte einen Moment.',
    en: 'You are sending too many messages. Wait a moment.',
    fr: 'Tu envoies trop de messages. Attends un instant.',
  },
  tooManyChats: {
    de: 'Du hast in kurzer Zeit zu viele Chats erstellt. Versuche es in ein paar Minuten wieder.',
    en: 'You created too many chats in a short time. Try again in a few minutes.',
    fr: 'Tu as créé trop de chats en peu de temps. Réessaie dans quelques minutes.',
  },
  tooManyInvites: {
    de: 'Du hast in kurzer Zeit zu viele QR-Codes erstellt. Versuche es in ein paar Minuten wieder.',
    en: 'You created too many QR codes in a short time. Try again in a few minutes.',
    fr: 'Tu as créé trop de codes QR en peu de temps. Réessaie dans quelques minutes.',
  },
  tooManyTranslations: {
    de: 'Es wurden zu viele Nachrichten übersetzt. Versuche es in einer Minute wieder.',
    en: 'Too many messages were translated. Try again in a minute.',
    fr: 'Trop de messages ont été traduits. Réessaie dans une minute.',
  },
} satisfies Record<string, StaticTranslationString>;
