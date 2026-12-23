import type { ChatMessage } from '@/features/chat/api/types';
import { profilePictureUrlOrUndefined } from '@/utils/profile-picture-url';

/** What a message read of its sender selects: the name and the version of the picture. */
export interface MessageSender {
  name: string;
  profilePictureVersion?: string | null;
}

/**
 * The sender fields a message carries to the client: its name and its picture, each only when
 * the sender has one. Bubbles, threads and thread summaries read the picture off the message
 * instead of looking the sender up among the chat's members, which the details no longer send,
 * see #2796.
 */
export const senderFieldsOf = (
  senderId: string | null | undefined,
  sender: MessageSender | null | undefined,
): Pick<ChatMessage, 'senderName' | 'senderPictureUrl'> => {
  const pictureUrl =
    senderId === null || senderId === undefined || sender === null || sender === undefined
      ? undefined
      : profilePictureUrlOrUndefined(senderId, sender.profilePictureVersion);
  return {
    ...(sender?.name ? { senderName: sender.name } : {}),
    ...(pictureUrl === undefined ? {} : { senderPictureUrl: pictureUrl }),
  };
};
