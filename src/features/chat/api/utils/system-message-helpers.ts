import type { StaticTranslationString } from '@/types/types';

export const getJoinGroupMessagePayload = (name: string): StaticTranslationString => ({
  de: `${name} ist der Gruppe beigetreten`,
  en: `${name} joined the group`,
  fr: `${name} a rejoint le groupe`,
});

export const getLeftGroupMessagePayload = (name: string): StaticTranslationString => ({
  de: `${name} hat die Gruppe verlassen`,
  en: `${name} left the group`,
  fr: `${name} a quitté le groupe`,
});

/** Says who closed a group for everyone, shaped like the `CHAT_CLOSED` message of `/admin`. */
export const getChatClosedMessagePayload = (
  name: string,
): StaticTranslationString & { systemMessageType: 'CHAT_ARCHIVED' } => ({
  de: `Dieser Chat wurde von ${name} geschlossen.`,
  en: `This chat was closed by ${name}.`,
  fr: `Ce chat a été fermé par ${name}.`,
  systemMessageType: 'CHAT_ARCHIVED',
});

export const getJoinedAsAdminMessagePayload = (name: string): StaticTranslationString => ({
  de: `${name} ist als Admin beigetreten`,
  en: `${name} joined as admin`,
  fr: `${name} a rejoint en tant qu'administrateur`,
});
