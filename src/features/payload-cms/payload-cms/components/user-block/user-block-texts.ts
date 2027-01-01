import type { StaticTranslationString } from '@/types/types';

export const appAccessLabel: StaticTranslationString = {
  de: 'Zugang zur App',
  en: 'Access to the app',
  fr: 'Accès à l’app',
};

export const openStateText: StaticTranslationString = { de: 'Offen', en: 'Open', fr: 'Ouvert' };

export const blockedStateText: StaticTranslationString = {
  de: 'Gesperrt',
  en: 'Blocked',
  fr: 'Bloqué',
};

export const neverLoggedInText: StaticTranslationString = {
  de: 'Diese Person ist nicht mit der Cevi.DB verknüpft. Sperren kannst du sie erst nach ihrer ersten Anmeldung.',
  en: 'This person is not linked to Cevi.DB. You can block them only after their first login.',
  fr: 'Cette personne n’est pas liée à Cevi.DB. Tu ne peux la bloquer qu’après sa première connexion.',
};

export const ownAccountText: StaticTranslationString = {
  de: 'Dich selbst kannst du nicht sperren.',
  en: 'You cannot block yourself.',
  fr: 'Tu ne peux pas te bloquer toi-même.',
};

export const blockedByText = (date: string, name: string): StaticTranslationString => ({
  de: `Seit ${date}, durch ${name}`,
  en: `Since ${date}, by ${name}`,
  fr: `Depuis le ${date}, par ${name}`,
});

export const blockText: StaticTranslationString = { de: 'Sperren', en: 'Block', fr: 'Bloquer' };

export const unblockText: StaticTranslationString = {
  de: 'Sperre aufheben',
  en: 'Unblock',
  fr: 'Débloquer',
};

export const savingText: StaticTranslationString = {
  de: 'Wird gespeichert …',
  en: 'Saving …',
  fr: 'Enregistrement …',
};

export const blockTitle = (name: string): StaticTranslationString => ({
  de: `${name} sperren?`,
  en: `Block ${name}?`,
  fr: `Bloquer ${name} ?`,
});

export const blockExplanation: StaticTranslationString = {
  de: 'Die Person wird auf allen Geräten abgemeldet, kann sich nicht mehr anmelden und erhält keine Push-Nachrichten mehr, auch keine Notfall-Pushes. Programm, Karte und Notfallnummern sieht sie weiterhin, alarmieren kann sie nur noch telefonisch. Ihre Chats, Beiträge und Schichteinsätze bleiben bestehen.\n\nDie Sperre gilt, bis ein Full Admin sie aufhebt.',
  en: 'The person is logged out on every device, can no longer log in and gets no more pushes, emergency pushes included. They still see the programme, the map and the emergency numbers, and can raise an alarm by phone only. Their chats, posts and Schichteinsätze stay.\n\nThe block holds until a full admin removes it.',
  fr: 'La personne est déconnectée sur tous ses appareils, ne peut plus se connecter et ne reçoit plus de notifications push, même en cas d’urgence. Elle voit toujours le programme, la carte et les numéros d’urgence, et ne peut donner l’alerte que par téléphone. Ses chats, ses messages et ses Schichteinsätze restent.\n\nLe blocage dure jusqu’à ce qu’un full admin le lève.',
};

export const reasonLabel: StaticTranslationString = { de: 'Grund', en: 'Reason', fr: 'Motif' };

export const reasonHint: StaticTranslationString = {
  de: 'Nur Full Admins sehen ihn. Halte ihn kurz und sachlich: Die Person darf Auskunft darüber verlangen. Mit der Sperre wird er gelöscht.',
  en: 'Only full admins see it. Keep it short and factual: the person may ask for it. It is deleted with the block.',
  fr: 'Seuls les full admins le voient. Reste bref et factuel : la personne a le droit de le demander. Il est supprimé avec le blocage.',
};

export const unblockTitle = (name: string): StaticTranslationString => ({
  de: `Sperre von ${name} aufheben?`,
  en: `Unblock ${name}?`,
  fr: `Débloquer ${name} ?`,
});

export const unblockExplanation: StaticTranslationString = {
  de: 'Die Person kann sich wieder anmelden. Der Grund der Sperre wird gelöscht.',
  en: 'The person can log in again. The reason of the block is deleted.',
  fr: 'La personne peut se reconnecter. Le motif du blocage est supprimé.',
};

export const blockedToast: StaticTranslationString = {
  de: 'Die Person ist gesperrt.',
  en: 'The person is blocked.',
  fr: 'La personne est bloquée.',
};

export const unblockedToast: StaticTranslationString = {
  de: 'Die Sperre ist aufgehoben.',
  en: 'The person is unblocked.',
  fr: 'Le blocage est levé.',
};

export const failedText: StaticTranslationString = {
  de: 'Das hat nicht geklappt. Lade die Seite neu und versuche es nochmals.',
  en: 'That did not work. Reload the page and try again.',
  fr: 'Cela n’a pas fonctionné. Recharge la page et réessaie.',
};

export const blockedPeopleTitle: StaticTranslationString = {
  de: 'Gesperrte Personen',
  en: 'Blocked people',
  fr: 'Personnes bloquées',
};

export const blockedPeopleIntro: StaticTranslationString = {
  de: 'Diese Personen können nichts nutzen, wofür man angemeldet sein muss. Sperren kannst du jemanden auf der Seite des Benutzers.',
  en: 'These people cannot use anything that needs a login. You block somebody on the page of the user.',
  fr: 'Ces personnes ne peuvent rien utiliser qui demande une connexion. Tu bloques quelqu’un sur la page de l’utilisateur.',
};

export const nobodyBlockedText: StaticTranslationString = {
  de: 'Niemand ist gesperrt.',
  en: 'Nobody is blocked.',
  fr: 'Personne n’est bloqué.',
};

export const blockedPeopleColumns: Record<
  'person' | 'since' | 'by' | 'reason' | 'action',
  StaticTranslationString
> = {
  person: { de: 'Person', en: 'Person', fr: 'Personne' },
  since: { de: 'Gesperrt seit', en: 'Blocked since', fr: 'Bloqué depuis' },
  by: { de: 'Gesperrt durch', en: 'Blocked by', fr: 'Bloqué par' },
  reason: reasonLabel,
  action: { de: 'Aktion', en: 'Action', fr: 'Action' },
};
