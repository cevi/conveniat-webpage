import type { ChatDetails } from '@/features/chat/api/types';
import { ChatType } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';

const typeText: Record<ChatType, StaticTranslationString> = {
  [ChatType.ONE_TO_ONE]: { de: 'Privater Chat', en: 'Private chat', fr: 'Chat privé' },
  [ChatType.GROUP]: { de: 'Gruppe', en: 'Group', fr: 'Groupe' },
  [ChatType.COURSE_GROUP]: { de: 'Workshop-Chat', en: 'Workshop chat', fr: 'Chat d’atelier' },
  [ChatType.ANNOUNCEMENT]: { de: 'Ankündigungen', en: 'Announcements', fr: 'Annonces' },
  [ChatType.SUPPORT_GROUP]: { de: 'Support', en: 'Support', fr: 'Support' },
  [ChatType.EMERGENCY]: { de: 'Notfall', en: 'Emergency', fr: 'Urgence' },
  [ChatType.FORUM]: { de: 'Forum', en: 'Forum', fr: 'Forum' },
  [ChatType.FORUM_CONVERSATION]: {
    de: 'Privates Gespräch',
    en: 'Private conversation',
    fr: 'Conversation privée',
  },
};

const courseText: Record<'PROGRAM' | 'SHIFT', StaticTranslationString> = {
  PROGRAM: { de: 'Workshop-Chat', en: 'Workshop chat', fr: 'Chat d’atelier' },
  SHIFT: { de: 'Schicht-Chat', en: 'Shift chat', fr: 'Chat de service' },
};

/**
 * What kind of chat it is, like "Gruppe". Only the details of a course's chat say whether it
 * belongs to a workshop or a Schichteinsatz; without that it is called a "Workshop-Chat".
 */
export const describeChatType = (
  chat: { type: string; courseType?: ChatDetails['courseType'] },
  locale: Locale,
): string => {
  if (chat.type === ChatType.COURSE_GROUP && chat.courseType !== undefined) {
    return courseText[chat.courseType][locale];
  }
  return (
    (typeText as Record<string, StaticTranslationString | undefined>)[chat.type]?.[locale] ?? ''
  );
};
