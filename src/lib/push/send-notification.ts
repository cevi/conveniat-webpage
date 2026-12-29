import { environmentVariables } from '@/config/environment-variables';
import prisma from '@/lib/db/prisma';
import type { NotificationType } from '@/lib/notification-type';
import { PushNotificationKind } from '@/lib/prisma/enums';
import type { PushOffSwitch } from '@/lib/push-switches';
import { enqueuePushNotification } from '@/lib/push/push-queue';
import { getAppShortName } from '@/utils/get-app-short-name';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('push:fanout');

interface SendNotificationOptions {
  /** What the push is about; recorded on every log row, span and metric of the send. */
  kind: PushNotificationKind;
  /** The switch in Einstellungen its recipients turn it off with. */
  offSwitch: PushOffSwitch;
  chatName?: string;
  senderName?: string;
  /** The chat is a direct chat between two people. */
  directChat?: boolean;
  title?: string;
  notificationType?: NotificationType;
  /** where the push leads, below the app host; the chat by default */
  path?: string;
  /** also push to those who muted the chat: somebody waits for help there, or it is a warning */
  ignoreMute?: boolean;
  /** hold the push back this long, for one that would come too early to be seen */
  delaySeconds?: number;
}

/**
 * Drops the people who muted the chat. An emergency is never muted: its pushes have to wake
 * people up, and `muteChat` refuses an emergency chat for the same reason.
 */
const withoutMutedMembers = async (
  recipientUserIds: string[],
  chatId: string,
  { kind, ignoreMute = false }: SendNotificationOptions,
): Promise<string[]> => {
  if (kind === PushNotificationKind.EMERGENCY || ignoreMute || recipientUserIds.length === 0) {
    return recipientUserIds;
  }

  const muted = await prisma.chatMembership.findMany({
    where: { chatId, userId: { in: recipientUserIds }, mutedAt: { not: null } },
    select: { userId: true },
  });
  if (muted.length === 0) return recipientUserIds;

  const mutedUserIds = new Set(muted.map((membership) => membership.userId));
  logger.debug('Push skipped for members who muted the chat', {
    'push.kind': kind,
    'chat.id': chatId,
    'push.muted.count': mutedUserIds.size,
  });
  return recipientUserIds.filter((userId) => !mutedUserIds.has(userId));
};

/**
 * Pushes a chat message to every device of the given people, through the delivery queue,
 * except to those who muted the chat or turned pushes of its kind off.
 *
 * Resolves once the deliveries are stored. The sends follow right away on this replica, and a
 * delivery that fails for the moment is retried, see `@/lib/push/push-queue`.
 *
 * @param message - The message content to send in the notification.
 * @param recipientUserIds - The people to notify.
 * @param chatId - The ID of the chat, used to construct the deep link URL.
 * @param messageId - The chat message, so the client can drop the push when the same message
 *   already arrived over the realtime stream.
 * @param options - What the push is about, optional formatting (chatName, senderName,
 *   title), and the notification type, which decides whether native clients present the
 *   push on the regular chat channel or on the emergency channel with its siren.
 */
export async function sendNotification(
  message: string,
  recipientUserIds: string[],
  chatId: string,
  messageId: string | undefined,
  options: SendNotificationOptions,
): Promise<{ success: boolean; error?: string }> {
  try {
    const unmutedRecipientUserIds = await withoutMutedMembers(recipientUserIds, chatId, options);
    if (unmutedRecipientUserIds.length === 0 && recipientUserIds.length > 0) {
      return { success: true, error: 'Every recipient muted the chat.' };
    }

    const { deliveries } = await enqueuePushNotification({
      kind: options.kind,
      offSwitch: options.offSwitch,
      recipientUserIds: unmutedRecipientUserIds,
      title: options.chatName ?? options.title ?? (await getAppShortName()),
      body:
        options.senderName === undefined || options.senderName === ''
          ? message
          : `${options.senderName}: ${message}`,
      senderName: options.senderName === '' ? undefined : options.senderName,
      directChat: options.directChat,
      url: environmentVariables.APP_HOST_URL + (options.path ?? '/app/chat/' + chatId),
      chatId,
      messageId,
      notificationType: options.notificationType,
      ignoreIfUrlMatches: true,
      delaySeconds: options.delaySeconds,
      // A chat push logs where the message is instead of its text, so the admin panel's push
      // history does not become a second copy of everybody's chats.
      logContent:
        messageId === undefined
          ? undefined
          : JSON.stringify({ type: 'chat_message', messageId, chatId }),
    });
    return deliveries === 0
      ? { success: true, error: 'No push notification subscriptions found.' }
      : { success: true };
  } catch (error: unknown) {
    logger.error('Queuing the push failed', {
      error,
      'push.kind': options.kind,
      'chat.id': chatId,
      'message.id': messageId,
    });
    return { success: false, error: 'Failed to send notification' };
  }
}
