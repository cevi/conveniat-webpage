import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';

/** Who writes in the group chat of a programme block; `none` is a block without one. */
export type CourseChatMode = 'none' | 'organisers' | 'everyone';

/**
 * The group chat a programme block has. A block that hides its participant list has none: the
 * organisers would read the list off the members of the chat.
 */
export const courseChatModeOf = (
  entry: Pick<CampScheduleEntry, 'group_chat' | 'hide_participant_list'>,
): CourseChatMode => (entry.hide_participant_list === true ? 'none' : (entry.group_chat ?? 'none'));

/** Whether whoever is enrolled sees the others in the chat. Who may write there is seen anyway. */
export const courseChatShowsMembers = (
  entry: Pick<
    CampScheduleEntry,
    'group_chat' | 'hide_participant_list' | 'group_chat_members_visible'
  >,
): boolean => courseChatModeOf(entry) === 'everyone' || entry.group_chat_members_visible === true;
