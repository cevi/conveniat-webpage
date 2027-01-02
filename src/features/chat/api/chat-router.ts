import { addParticipants } from '@/features/chat/api/mutations/add-participants';
import { archiveChat } from '@/features/chat/api/mutations/archive-chat';
import { createChat } from '@/features/chat/api/mutations/create-chat';
import { createChatInvite } from '@/features/chat/api/mutations/create-chat-invite';
import { createMessage } from '@/features/chat/api/mutations/create-message';
import { deleteMessage } from '@/features/chat/api/mutations/delete-message';
import { editMessage } from '@/features/chat/api/mutations/edit-message';
import { getUploadUrl } from '@/features/chat/api/mutations/get-upload-url';
import { hideChat } from '@/features/chat/api/mutations/hide-chat';
import { leaveChat } from '@/features/chat/api/mutations/leave-chat';
import { markChatAsRead } from '@/features/chat/api/mutations/mark-chat-as-read';
import { markChatUnread } from '@/features/chat/api/mutations/mark-chat-unread';
import { markThreadAsRead } from '@/features/chat/api/mutations/mark-thread-as-read';
import { muteChat } from '@/features/chat/api/mutations/mute-chat';
import { onlinePing } from '@/features/chat/api/mutations/online-ping';
import { pinChat } from '@/features/chat/api/mutations/pin-chat';
import { redeemChatInvite } from '@/features/chat/api/mutations/redeem-chat-invite';
import { removeParticipant } from '@/features/chat/api/mutations/remove-participant';
import { renameChat } from '@/features/chat/api/mutations/rename-chat';
import { sendCallSignal } from '@/features/chat/api/mutations/send-call-signal';
import { signalTyping } from '@/features/chat/api/mutations/signal-typing';
import { startChatFromWristband } from '@/features/chat/api/mutations/start-chat-from-wristband';
import { toggleReaction } from '@/features/chat/api/mutations/toggle-reaction';
import { updateMessageContent } from '@/features/chat/api/mutations/update-message-content';
import { getCallIceServers } from '@/features/chat/api/queries/get-call-ice-servers';
import { getChat } from '@/features/chat/api/queries/get-chat';
import { getChatMemberList } from '@/features/chat/api/queries/get-chat-member-list';
import { getChatMessages } from '@/features/chat/api/queries/get-chat-messages';
import { getDownloadUrl } from '@/features/chat/api/queries/get-download-url';
import { getFeatureFlags } from '@/features/chat/api/queries/get-feature-flags';
import { getGroupMemberLimit } from '@/features/chat/api/queries/get-group-member-limit';
import { getMessage } from '@/features/chat/api/queries/get-message';
import { getMessageTranslation } from '@/features/chat/api/queries/get-message-translation';
import { getMessagesAfter } from '@/features/chat/api/queries/get-messages-after';
import { getPendingCall } from '@/features/chat/api/queries/get-pending-call';
import { getUnreadMarker } from '@/features/chat/api/queries/get-unread-marker';
import { getUser } from '@/features/chat/api/queries/get-user';
import { getChatList, getHiddenChatList } from '@/features/chat/api/queries/list-chats';
import { listContacts } from '@/features/chat/api/queries/list-contacts';
import { checkCapability } from '@/lib/capabilities';
import { CapabilityAction, CapabilitySubject } from '@/lib/capabilities/types';
import { createTRPCRouter, trpcBaseProcedure } from '@/trpc/init';
import { z } from 'zod';

export const chatRouter = createTRPCRouter({
  archiveChat,
  hideChat,
  leaveChat,
  markChatAsRead,
  markThreadAsRead,
  pinChat,
  muteChat,
  markChatUnread,
  createChat: createChat,
  createChatInvite,
  redeemChatInvite,
  startChatFromWristband,
  user: getUser,
  contacts: listContacts,
  onlinePing,
  signalTyping,
  renameChat,
  chats: getChatList,
  hiddenChats: getHiddenChatList,
  chatDetails: getChat,
  getChatMemberList,
  sendMessage: createMessage,
  toggleReaction,
  infiniteMessages: getChatMessages,
  getMessagesAfter,
  getMessage: getMessage,
  getMessageTranslation: getMessageTranslation,
  getUnreadMarker,
  deleteMessage,
  editMessage,
  updateMessageContent: updateMessageContent,
  getUploadUrl: getUploadUrl,
  getDownloadUrl: getDownloadUrl,
  addParticipants: addParticipants,
  removeParticipant: removeParticipant,
  getFeatureFlags: getFeatureFlags,
  getGroupMemberLimit,
  sendCallSignal,
  getCallIceServers,
  getPendingCall,
  checkCapability: trpcBaseProcedure
    .input(
      z.object({
        subject: z.enum(CapabilitySubject),
        action: z.enum(CapabilityAction),
        chatId: z.string().optional(),
      }),
    )
    .query(async ({ input, ctx }): Promise<boolean> => {
      return checkCapability(ctx.prisma, input.action, input.subject, input.chatId);
    }),
});
