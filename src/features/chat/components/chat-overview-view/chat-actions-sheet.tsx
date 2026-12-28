'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { LeaveChatDialog } from '@/features/chat/components/chat-details-view/leave-chat';
import { ChatAvatar } from '@/features/chat/components/ui/chat-avatar';
import { SheetActionRow } from '@/features/chat/components/ui/sheet-action-row';
import { ChatIdProvider } from '@/features/chat/context/chat-id-context';
import { useHideChatContext } from '@/features/chat/context/hide-chat-context';
import type { ChatListActions } from '@/features/chat/hooks/use-chat-list-actions';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { describeChatType } from '@/features/chat/utils/chat-type-text';
import { canHideChat, canLeaveChat, isHelpChatType } from '@/lib/chat-action-permissions';
import { ChatType } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';
import {
  Bell,
  BellOff,
  Eye,
  EyeOff,
  Info,
  LogOut,
  MessageSquareDot,
  MessageSquareText,
  Pin,
  PinOff,
} from 'lucide-react';
import type React from 'react';
import { useMemo, useState } from 'react';

const text = {
  pin: { de: 'Oben anheften', en: 'Pin to top', fr: 'Épingler en haut' },
  unpin: { de: 'Lösen', en: 'Unpin', fr: 'Désépingler' },
  mute: { de: 'Stummschalten', en: 'Mute', fr: 'Mettre en sourdine' },
  unmute: { de: 'Stummschaltung aufheben', en: 'Unmute', fr: 'Réactiver les notifications' },
  markUnread: { de: 'Als ungelesen markieren', en: 'Mark as unread', fr: 'Marquer comme non lu' },
  markRead: { de: 'Als gelesen markieren', en: 'Mark as read', fr: 'Marquer comme lu' },
  groupInfo: { de: 'Gruppen-Infos', en: 'Group info', fr: 'Infos du groupe' },
  chatInfo: { de: 'Chat-Infos', en: 'Chat info', fr: 'Infos du chat' },
  leave: { de: 'Gruppe verlassen', en: 'Leave group', fr: 'Quitter le groupe' },
  hide: { de: 'Ausblenden', en: 'Hide', fr: 'Masquer' },
  unhide: { de: 'Einblenden', en: 'Unhide', fr: 'Réafficher' },
  muted: { de: 'stummgeschaltet', en: 'muted', fr: 'en sourdine' },
  pinned: { de: 'angeheftet', en: 'pinned', fr: 'épinglé' },
} satisfies Record<string, StaticTranslationString>;

/**
 * What a long press on a chat of the list offers: pin, mute, mark (un)read, hide, as a
 * swipe does, and its details; and in red, leaving a group, with the same question the details
 * ask. Closing a group for everyone is left to the details, where it says what it does.
 */
export const ChatActionsSheet: React.FC<{
  chat: ChatWithMessagePreview | undefined;
  /** the chat is one the user hid; it can be put back, and a pin would show nowhere */
  isHidden?: boolean;
  /** the row the actions belong to; on a desktop they open under it */
  anchor?: HTMLElement | null;
  onClose: () => void;
  actions: ChatListActions;
  locale: Locale;
}> = ({ chat, isHidden = false, anchor, onClose, actions, locale }) => {
  const { hideChat, unhideChat } = useHideChatContext();
  const anchorReference = useMemo(() => ({ current: anchor ?? null }), [anchor]);
  const [leaving, setLeaving] = useState<ChatWithMessagePreview>();

  const act = (action: () => void): void => {
    action();
    onClose();
  };

  let sheet: React.ReactNode;
  if (chat !== undefined) {
    const isGroup = chat.chatType === ChatType.GROUP || chat.chatType === ChatType.COURSE_GROUP;
    const isMuted = chat.isMuted === true;
    const isPinnedByMe = chat.isPinnedByMe === true;
    const isUnread = chat.unreadCount > 0 || chat.isMarkedUnread === true;
    const canHide = canHideChat(chat);
    const canLeave = canLeaveChat(chat);
    const description = [
      describeChatType({ type: chat.chatType }, locale),
      ...(isMuted ? [text.muted[locale]] : []),
      ...(chat.isPinned === true ? [text.pinned[locale]] : []),
    ].join(' · ');

    sheet = (
      <BottomSheet
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={chat.name}
        description={description}
        leading={<ChatAvatar chat={chat} />}
        showClose={false}
        {...(anchor == undefined ? {} : { anchor: anchorReference })}
      >
        <ul className="border-line -mx-5 border-t px-2 pt-2">
          {/* a pin set for everyone from the CMS is not the user's to take away */}
          {!isHidden && chat.isPinnedForEveryone !== true && (
            <SheetActionRow
              icon={isPinnedByMe ? PinOff : Pin}
              label={isPinnedByMe ? text.unpin[locale] : text.pin[locale]}
              onClick={() => act(() => actions.pin(chat, !isPinnedByMe))}
            />
          )}
          {/* somebody waits for help there: its messages have to reach people */}
          {!isHelpChatType(chat.chatType) && (
            <SheetActionRow
              icon={isMuted ? Bell : BellOff}
              label={isMuted ? text.unmute[locale] : text.mute[locale]}
              onClick={() => act(() => actions.mute(chat, !isMuted))}
            />
          )}
          <SheetActionRow
            icon={isUnread ? MessageSquareText : MessageSquareDot}
            label={isUnread ? text.markRead[locale] : text.markUnread[locale]}
            onClick={() => act(() => actions.markUnread(chat, !isUnread))}
          />
          {isHidden && (
            <SheetActionRow
              icon={Eye}
              label={text.unhide[locale]}
              onClick={() => act(() => unhideChat(chat.id))}
            />
          )}
          {!isHidden && canHide && (
            <SheetActionRow
              icon={EyeOff}
              label={text.hide[locale]}
              onClick={() => act(() => hideChat(chat.id))}
            />
          )}
          <SheetActionRow
            icon={Info}
            label={isGroup ? text.groupInfo[locale] : text.chatInfo[locale]}
            href={`/app/chat/${chat.id}/details`}
            onClick={onClose}
          />
        </ul>
        {canLeave && (
          <ul className="border-line -mx-5 mt-2 border-t px-2 pt-2">
            <SheetActionRow
              icon={LogOut}
              label={text.leave[locale]}
              destructive
              onClick={() => act(() => setLeaving(chat))}
            />
          </ul>
        )}
      </BottomSheet>
    );
  }

  return (
    <>
      {sheet}
      {leaving !== undefined && (
        <ChatIdProvider chatId={leaving.id}>
          <LeaveChatDialog
            open
            onOpenChange={(open) => {
              if (!open) setLeaving(undefined);
            }}
          />
        </ChatIdProvider>
      )}
    </>
  );
};
