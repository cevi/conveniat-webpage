import { ChatType } from '@/lib/prisma/enums';

/**
 * Whether several people write in a chat of this type, so that a message has to say who wrote it.
 * A private chat is named after the one other person in it, and a channel speaks for the camp.
 *
 * @param chatType - the type of the chat, or an empty string while it is not known yet; an
 *   unknown type names nobody, so that no name flashes in a private chat while it loads
 */
export const hasSeveralWriters = (chatType: string): boolean =>
  chatType !== '' && chatType !== ChatType.ONE_TO_ONE && chatType !== ChatType.ANNOUNCEMENT;
