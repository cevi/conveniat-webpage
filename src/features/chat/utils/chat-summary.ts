import type { ChatDetails } from '@/features/chat/api/types';
import { ChatMembershipPermission } from '@/lib/prisma/enums';

/**
 * Reads of the chat details that a cache persisted before the summary replaced the member list
 * answered through `participants`, see #2796. A phone holds that older shape for up to the
 * cache's seven days and the new one beside it, so every read takes both: the summary field the
 * server sends now, or the member list an older release persisted.
 */

/** The permission the caller holds in the chat, from their own membership. */
export const callerPermissionOf = (
  details: ChatDetails | undefined,
  userId: string | undefined,
): ChatMembershipPermission | undefined =>
  details?.self?.chatPermission ??
  (userId === undefined
    ? undefined
    : details?.participants?.find((participant) => participant.id === userId)?.chatPermission);

/** How many members the chat has, the caller included. */
export const memberCountOf = (details: ChatDetails | undefined): number =>
  details?.memberCount ?? details?.participants?.length ?? 0;

/** The chat's owners, the caller included when they are one. */
export const ownersOf = (details: ChatDetails | undefined): { id: string; name: string }[] =>
  details?.owners ??
  details?.participants
    ?.filter((participant) => participant.chatPermission === ChatMembershipPermission.OWNER)
    .map((participant) => ({ id: participant.id, name: participant.name })) ??
  [];

/** The owners besides the caller; empty when they are the only one, or nobody owns the chat. */
export const otherOwnersOf = (
  details: ChatDetails | undefined,
  userId: string | undefined,
): { id: string; name: string }[] => ownersOf(details).filter((owner) => owner.id !== userId);

/** Up to five members beside the caller, whom the header's member line names. */
export const heroMembersOf = (
  details: ChatDetails | undefined,
  userId: string | undefined,
): { id: string; name: string }[] =>
  details?.heroes ??
  details?.participants
    ?.filter((participant) => participant.id !== userId)
    .map((participant) => ({ id: participant.id, name: participant.name })) ??
  [];

/**
 * How many members beside the caller the header's member line counts. Undefined until the
 * details say, so the line falls back to counting the heroes it names.
 */
export const otherMemberCountOf = (details: ChatDetails | undefined): number | undefined =>
  details?.memberCount === undefined ? undefined : Math.max(0, details.memberCount - 1);

/** The other member of a one-to-one chat, with their online state. */
export const partnerOf = (
  details: ChatDetails | undefined,
  userId: string | undefined,
): { id: string; name: string; isOnline: boolean; pictureUrl?: string | undefined } | undefined =>
  details?.partner ?? details?.participants?.find((participant) => participant.id !== userId);
