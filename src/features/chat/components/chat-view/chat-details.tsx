'use client';
import { AppFooterController } from '@/components/footer/hide-footer-context';
import type { ChatDetails as ChatDetailsData } from '@/features/chat/api/types';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import { userErrorMessage } from '@/utils/user-error-message';
import type React from 'react';
import { useMemo, useState } from 'react';

import { IconTile } from '@/components/ui/icon-tile';
import { SectionLabel } from '@/components/ui/section-label';
import type { Contact } from '@/features/chat/api/queries/list-contacts';
import { CloseChat } from '@/features/chat/components/chat-details-view/close-chat';
import { HideChat } from '@/features/chat/components/chat-details-view/hide-chat';
import { LeaveChat } from '@/features/chat/components/chat-details-view/leave-chat';
import { AddParticipants } from '@/features/chat/components/chat-details-view/sections/add-participants';
import { ChatCapabilities } from '@/features/chat/components/chat-details-view/sections/chat-capabilities';
import { ChatCourseSection } from '@/features/chat/components/chat-details-view/sections/chat-course-section';
import { ChatDetailsHeader } from '@/features/chat/components/chat-details-view/sections/chat-details-header';
import { ChatNameSection } from '@/features/chat/components/chat-details-view/sections/chat-name-section';
import { MemberActionsSheet } from '@/features/chat/components/chat-details-view/sections/member-actions-sheet';
import type { DetailsParticipant } from '@/features/chat/components/chat-details-view/sections/participants-list';
import { ParticipantsList } from '@/features/chat/components/chat-details-view/sections/participants-list';
import { PartnerPicture } from '@/features/chat/components/chat-details-view/sections/partner-picture';
import { chatScreenClassName } from '@/features/chat/components/chat-view/chat-client-component';
import { ChatDetailsPageSkeleton } from '@/features/chat/components/chat-view/chat-details-skeleton';
import {
  chatErrorTitleText,
  chatOfflineDescriptionText,
  QueryUnavailable,
} from '@/features/chat/components/ui/query-unavailable';
import { useChatId } from '@/features/chat/context/chat-id-context';
import { useHideChatContext } from '@/features/chat/context/hide-chat-context';
import { useAddParticipants } from '@/features/chat/hooks/use-add-participants';
import { useChatMemberList } from '@/features/chat/hooks/use-chat-member-list';
import { useChatDetail } from '@/features/chat/hooks/use-chats';
import { useCreateChat } from '@/features/chat/hooks/use-create-chat';
import { useRemoveParticipants } from '@/features/chat/hooks/use-remove-participant';
import { useUpdateChatMutation } from '@/features/chat/hooks/use-update-chat-mutation';
import { useUserCanArchiveChat } from '@/features/chat/hooks/use-user-can-archive';
import { findCachedChat } from '@/features/chat/utils/cached-chat-lists';
import {
  callerPermissionOf,
  memberCountOf,
  ownersOf,
  partnerOf,
} from '@/features/chat/utils/chat-summary';
import { describeChatType } from '@/features/chat/utils/chat-type-text';
import {
  describeContactFunktionen,
  describeContactHof,
  matchesContactSearch,
} from '@/features/chat/utils/contact-search';
import { queryAvailability } from '@/features/chat/utils/query-availability';
import { splitDisplayName } from '@/features/chat/utils/split-display-name';
import { canHideChat, canLeaveChat, isHelpChatType } from '@/lib/chat-action-permissions';
import { isChatArchived } from '@/lib/chat-shared';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Info, Megaphone, Siren, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { useCurrentLocale } from '@/hooks/use-current-locale';

import { useQuery, useQueryClient } from '@tanstack/react-query';

/** The function and Hof lines of a participant; empty for someone not among the contacts. */
const participantLines = (
  contact: Contact | undefined,
): { funktionLine: string; hofLine: string } =>
  contact === undefined
    ? { funktionLine: '', hofLine: '' }
    : { funktionLine: describeContactFunktionen(contact), hofLine: describeContactHof(contact) };

const addFailedText: StaticTranslationString = {
  de: 'Die ausgewählten Personen konnten nicht hinzugefügt werden.',
  en: 'The selected people could not be added.',
  fr: "Les personnes sélectionnées n'ont pas pu être ajoutées.",
};

const forYouText: StaticTranslationString = { de: 'Für dich', en: 'For you', fr: 'Pour toi' };

const leaveLabelText: StaticTranslationString = {
  de: 'Verlassen',
  en: 'Leave',
  fr: 'Quitter',
};

const leaveAndCloseLabelText: StaticTranslationString = {
  de: 'Verlassen & Schliessen',
  en: 'Leave & close',
  fr: 'Quitter & fermer',
};

const openEmergencyText: StaticTranslationString = {
  de: 'Offene Notfall-Chats können nicht ausgeblendet werden. Sobald das Piket den Fall abschliesst, kannst du ihn ausblenden.',
  en: 'Open emergency chats cannot be hidden. As soon as the on-call team closes the case, you can hide it.',
  fr: 'Les chats d’urgence ouverts ne peuvent pas être masqués. Dès que le piquet clôt le cas, tu pourras le masquer.',
};

const openSupportText: StaticTranslationString = {
  de: 'Offene Support-Chats können nicht ausgeblendet werden. Sobald dein Anliegen abgeschlossen ist, kannst du den Chat ausblenden.',
  en: 'Open support chats cannot be hidden. As soon as your request is closed, you can hide the chat.',
  fr: 'Les chats de support ouverts ne peuvent pas être masqués. Dès que ta demande est close, tu pourras masquer le chat.',
};

const actionCardClassName = 'border-line overflow-hidden rounded-[14px] border bg-white';

/** Why there is no "Chat ausblenden" while somebody waits for help in the chat. */
const OpenHelpChatNotice: React.FC<{ isEmergency: boolean; locale: Locale }> = ({
  isEmergency,
  locale,
}) => (
  <div className="bg-quiet flex items-start gap-3 rounded-[14px] px-4 py-3 text-[13px] text-green-700">
    <Info className="h-5 w-5 shrink-0" aria-hidden="true" />
    <p>{(isEmergency ? openEmergencyText : openSupportText)[locale]}</p>
  </div>
);

const createdByYouText: StaticTranslationString = {
  de: 'erstellt von dir',
  en: 'created by you',
  fr: 'créé par toi',
};

const createdByText: StaticTranslationString = {
  de: 'erstellt von {name}',
  en: 'created by {name}',
  fr: 'créé par {name}',
};

const createdOnText: StaticTranslationString = {
  de: 'am {date}',
  en: 'on {date}',
  fr: 'le {date}',
};

const createdText: StaticTranslationString = {
  de: 'erstellt am {date}',
  en: 'created on {date}',
  fr: 'créé le {date}',
};

const creationDateOptions: Intl.DateTimeFormatOptions = {
  timeZone: 'Europe/Zurich',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};

const creationDateFormats = {
  de: new Intl.DateTimeFormat('de-CH', creationDateOptions),
  en: new Intl.DateTimeFormat('en-US', creationDateOptions),
  fr: new Intl.DateTimeFormat('fr-CH', creationDateOptions),
} as const;

/** "21. Okt. 2026" on the camp's calendar; empty for a date a stale cache cannot give. */
const formatCreationDate = (createdAt: Date | string | undefined, locale: Locale): string => {
  if (createdAt === undefined) return '';
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? '' : creationDateFormats[locale].format(date);
};

const heroTileClassName = 'h-[72px] w-[72px] rounded-full [&_svg]:h-8 [&_svg]:w-8';

/** The big picture of the chat: the other person, or an icon for what kind of chat it is. */
const ChatHeroAvatar: React.FC<{
  chat: ChatDetailsData;
  currentUser: string | undefined;
  locale: Locale;
}> = ({ chat, currentUser, locale }) => {
  if (chat.type === ChatType.ONE_TO_ONE) {
    const partner = partnerOf(chat, currentUser);
    if (partner !== undefined) {
      return (
        <PartnerPicture
          id={partner.id}
          name={partner.name}
          pictureUrl={partner.pictureUrl}
          locale={locale}
        />
      );
    }
  }
  if (chat.type === ChatType.ANNOUNCEMENT)
    return <IconTile icon={Megaphone} className={heroTileClassName} />;
  // red belongs to Notfall, and this is one
  if (chat.type === ChatType.EMERGENCY)
    return <IconTile icon={Siren} className={cn(heroTileClassName, 'bg-red-50 text-red-700')} />;
  return <IconTile icon={Users} className={heroTileClassName} />;
};

const isChatAdmin = (permission: string | undefined): boolean =>
  permission === ChatMembershipPermission.OWNER || permission === ChatMembershipPermission.ADMIN;

export const ChatDetails: React.FC = () => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const chatId = useChatId();
  const router = useRouter();
  const chatDetailQuery = useChatDetail(chatId);
  const { data: chatDetails } = chatDetailQuery;
  const availability = queryAvailability(chatDetailQuery);

  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [memberInSheet, setMemberInSheet] = useState<DetailsParticipant | undefined>();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContactsToAdd, setSelectedContactsToAdd] = useState<Contact[]>([]);
  const { data: allContacts, isLoading: isLoadingContacts } = useQuery(
    trpc.chat.contacts.queryOptions({}),
  );
  const updateChatMutation = useUpdateChatMutation();
  const addParticipantsMutation = useAddParticipants();
  const removeParticipantMutation = useRemoveParticipants();
  const { data: currentUser } = useQuery(trpc.chat.user.queryOptions({}));
  const { data: maxGroupMembers } = useQuery(trpc.chat.getGroupMemberLimit.queryOptions());
  const { createChat } = useCreateChat();
  const queryClient = useQueryClient();
  const { unhideChat } = useHideChatContext();
  const canClose = useUserCanArchiveChat(chatId);

  // An announcement or a forum topic holds the whole camp and shows no member list; every other
  // chat pages through its members here, the details summarise the rest, see #2796.
  const showsMemberList =
    chatDetails !== undefined &&
    chatDetails.type !== ChatType.ANNOUNCEMENT &&
    chatDetails.type !== ChatType.FORUM;
  const { members: memberList, sentinelReference } = useChatMemberList(chatId, showsMemberList);

  const isGroupChat = memberCountOf(chatDetails) > 2;
  const isAnnouncement = chatDetails?.type === ChatType.ANNOUNCEMENT;
  const isCourseGroup = chatDetails?.type === ChatType.COURSE_GROUP;

  // Everyone the screen knows to be a member: the loaded member pages, and the whole list a
  // cache persisted before the summary replaced it still holds.
  const knownMemberIds = useMemo(() => {
    const ids = new Set(memberList.map((member) => member.id));
    for (const participant of chatDetails?.participants ?? []) ids.add(participant.id);
    return ids;
  }, [memberList, chatDetails?.participants]);

  // Memoize the list of contacts that can be added (not already in the chat). Only the loaded
  // member pages are known, so in a big chat someone who is already a member can show as
  // addable; `addParticipants` skips existing members anyway, which makes that a no-op.
  const addableContacts = useMemo(() => {
    if (!allContacts || !chatDetails) return [];
    return allContacts.filter(
      (contact) =>
        !knownMemberIds.has(contact.userId) && matchesContactSearch(contact, searchQuery),
    );
  }, [allContacts, chatDetails, knownMemberIds, searchQuery]);

  // The participants come without their Hof and functions; the contacts, already loaded for
  // adding people, carry them. Your own row stays without, the contacts leave you out.
  const contactById = useMemo(
    () => new Map((allContacts ?? []).map((contact) => [contact.userId, contact])),
    [allContacts],
  );

  // without this, a lost connection or a failed load with nothing cached pulses forever
  if (availability !== 'loading' && availability !== 'ready') {
    return (
      <div className={chatScreenClassName}>
        <AppFooterController hideAppFooter />
        <ChatDetailsHeader chatId={chatId} locale={locale} />
        <div className="flex flex-1 items-center justify-center">
          <QueryUnavailable
            availability={availability}
            offlineDescription={chatOfflineDescriptionText[locale]}
            errorTitle={chatErrorTitleText[locale]}
            onRetry={() => void chatDetailQuery.refetch()}
            isRetrying={chatDetailQuery.isFetching}
            locale={locale}
          />
        </div>
      </div>
    );
  }
  if (chatDetails === undefined) return <ChatDetailsPageSkeleton />;

  const currentPermission = callerPermissionOf(chatDetails, currentUser);
  const isAdmin = isChatAdmin(currentPermission);
  const isGroup = chatDetails.type === ChatType.GROUP;
  const chatState = {
    chatType: chatDetails.type,
    status: chatDetails.status,
    isArchived: isChatArchived(chatDetails),
  };
  const canLeave = canLeaveChat(chatState);
  // a hidden chat can always be put back, whatever became of it since
  const canChangeHidden = chatDetails.isHidden === true || canHideChat(chatState);
  // mirrors `addParticipants` and `removeParticipant`: a group's admins, and never its owner
  const canManage = isGroup && isAdmin && !isChatArchived(chatDetails);
  // mirrors the check in `addParticipants`: only groups created by participants are capped
  const openGroupSlots =
    isGroup && maxGroupMembers !== undefined
      ? Math.max(0, maxGroupMembers - memberCountOf(chatDetails))
      : undefined;
  const isAtGroupLimit =
    openGroupSlots !== undefined && selectedContactsToAdd.length >= openGroupSlots;

  const addError =
    addParticipantsMutation.error === null
      ? undefined
      : userErrorMessage(addParticipantsMutation.error, locale, chatErrorTexts, addFailedText);

  const owner = ownersOf(chatDetails)[0];
  let meta = describeChatType(chatDetails, locale);
  const createdOn = formatCreationDate(chatDetails.createdAt, locale);
  if (isGroup && owner !== undefined) {
    const createdBy =
      owner.id === currentUser
        ? createdByYouText[locale]
        : createdByText[locale].replace('{name}', splitDisplayName(owner.name).primary);
    meta =
      createdOn === ''
        ? `${meta} · ${createdBy}`
        : `${meta} · ${createdBy} ${createdOnText[locale].replace('{date}', createdOn)}`;
  } else if (createdOn !== '') {
    meta = `${meta} · ${createdText[locale].replace('{date}', createdOn)}`;
  }

  const handleToggleContactSelection = (contact: Contact): void => {
    setSelectedContactsToAdd((previous) => {
      if (previous.some((c) => c.userId === contact.userId)) {
        return previous.filter((c) => c.userId !== contact.userId);
      }
      if (openGroupSlots !== undefined && previous.length >= openGroupSlots) return previous;
      return [...previous, contact];
    });
  };

  const handleAddParticipants = (): void => {
    if (selectedContactsToAdd.length === 0) return;
    addParticipantsMutation.mutate(
      {
        chatId: chatDetails.id,
        participantIds: selectedContactsToAdd.map((c) => c.userId),
      },
      // the added people are members now and would otherwise still count against the limit
      {
        onSuccess: () => {
          setSelectedContactsToAdd([]);
          setSearchQuery('');
          setIsAddSheetOpen(false);
        },
      },
    );
  };

  /** Opens the private chat with someone, or starts it; needs them among the contacts. */
  const messageAction = (participantId: string): (() => void) | undefined => {
    const contact = contactById.get(participantId);
    if (contact === undefined) return undefined;
    return (): void => {
      const existing = findCachedChat(
        { trpc, queryClient },
        (chat) =>
          chat.chatType === ChatType.ONE_TO_ONE &&
          chat.partner?.userId === participantId &&
          chat.isArchived !== true,
      );
      // writing to somebody brings their chat back, as starting one from the contacts does
      if (existing?.isHidden === true) unhideChat(existing.chat.id);
      router.push(
        `/app/chat/${existing?.chat.id ?? createChat({ chatName: undefined, members: [contact] })}`,
      );
    };
  };

  const canRemove = (participant: DetailsParticipant): boolean =>
    canManage && participant.chatPermission !== ChatMembershipPermission.OWNER;

  const participants: DetailsParticipant[] = memberList.map((member) => ({
    ...member,
    ...participantLines(contactById.get(member.id)),
  }));

  return (
    <div className="bg-page fixed top-(--app-top-inset) z-[110] flex h-[calc(100dvh-var(--app-top-inset))] w-screen flex-col overflow-y-hidden xl:absolute xl:inset-0 xl:z-0 xl:h-auto xl:w-auto">
      <AppFooterController hideAppFooter />

      <ChatDetailsHeader chatId={chatId} locale={locale} />

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-6 pb-10">
        <div className="mx-auto flex max-w-2xl flex-col gap-6">
          <ChatNameSection
            avatar={<ChatHeroAvatar chat={chatDetails} currentUser={currentUser} locale={locale} />}
            currentName={chatDetails.name}
            meta={meta}
            description={chatDetails.description}
            canRename={isGroupChat}
            isSaving={updateChatMutation.isPending}
            locale={locale}
            onSaveName={(newName) => {
              updateChatMutation.mutate({ chatUuid: chatDetails.id, newName });
            }}
          />

          {isCourseGroup &&
            chatDetails.courseId !== null &&
            chatDetails.courseId !== undefined &&
            chatDetails.courseId !== '' && (
              <ChatCourseSection
                courseId={chatDetails.courseId}
                isShift={chatDetails.courseType === 'SHIFT'}
                locale={locale}
              />
            )}

          {!isAnnouncement && (
            <ParticipantsList
              participants={participants}
              count={memberCountOf(chatDetails)}
              sentinelReference={sentinelReference}
              currentUser={currentUser}
              onAdd={canManage ? (): void => setIsAddSheetOpen(true) : undefined}
              actionFor={(participant) => {
                if (canRemove(participant)) {
                  return { kind: 'menu', run: () => setMemberInSheet(participant) };
                }
                const sendMessage = messageAction(participant.id);
                return sendMessage === undefined
                  ? undefined
                  : { kind: 'message', run: sendMessage };
              }}
              locale={locale}
            />
          )}

          <ChatCapabilities
            capabilities={chatDetails.capabilities}
            chatPermission={currentPermission}
            isAnnouncement={isAnnouncement}
            locale={locale}
          />

          {canChangeHidden && (
            <section>
              <SectionLabel className="px-1 pb-2">{forYouText[locale]}</SectionLabel>
              <div className={actionCardClassName}>
                <HideChat />
              </div>
            </section>
          )}
          {!canChangeHidden && isHelpChatType(chatDetails.type) && (
            <OpenHelpChatNotice
              isEmergency={chatDetails.type === ChatType.EMERGENCY}
              locale={locale}
            />
          )}

          {(canLeave || canClose) && (
            <section>
              <SectionLabel className="px-1 pb-2">
                {(canClose ? leaveAndCloseLabelText : leaveLabelText)[locale]}
              </SectionLabel>
              <div className={cn(actionCardClassName, 'divide-line divide-y')}>
                {canLeave && <LeaveChat />}
                {canClose && <CloseChat />}
              </div>
            </section>
          )}
        </div>
      </div>

      {canManage && (
        <AddParticipants
          open={isAddSheetOpen}
          onOpenChange={setIsAddSheetOpen}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedContacts={selectedContactsToAdd}
          addableContacts={addableContacts}
          onToggleSelection={handleToggleContactSelection}
          onAddParticipants={handleAddParticipants}
          isLoadingContacts={isLoadingContacts}
          isAdding={addParticipantsMutation.isPending}
          addError={addError}
          isAtGroupLimit={isAtGroupLimit}
          maxGroupMembers={maxGroupMembers}
          locale={locale}
        />
      )}

      <MemberActionsSheet
        participant={memberInSheet}
        onClose={() => {
          setMemberInSheet(undefined);
          removeParticipantMutation.reset();
        }}
        onSendMessage={memberInSheet === undefined ? undefined : messageAction(memberInSheet.id)}
        onRemove={
          memberInSheet !== undefined && canRemove(memberInSheet)
            ? (onDone): void =>
                removeParticipantMutation.mutate(
                  { chatId: chatDetails.id, participantId: memberInSheet.id },
                  { onSuccess: onDone },
                )
            : undefined
        }
        isRemoving={removeParticipantMutation.isPending}
        hasRemoveFailed={removeParticipantMutation.isError}
        locale={locale}
      />
    </div>
  );
};
