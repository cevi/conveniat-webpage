import {
  localizedEntriesOf,
  localizedEntryOf,
} from '@/features/chat/components/chat-view/message/utils/localized-payload';
import type { AnnouncementTargetPayload } from '@/features/payload-cms/payload-cms/utils/announcement-targets';
import type { Locale } from '@/types/types';

/** What an announcement points to, as it was when the announcement was sent. */
export type MessageTarget = AnnouncementTargetPayload;

const kinds = new Set<unknown>(['block', 'shift', 'place', 'page']);

const isMessageTarget = (value: unknown): value is MessageTarget => {
  if (typeof value !== 'object' || value === null) return false;
  const { kind, id, title, path } = value as Record<string, unknown>;
  return (
    kinds.has(kind) &&
    typeof id === 'string' &&
    typeof title === 'string' &&
    (kind !== 'page' || typeof path === 'string')
  );
};

/**
 * The targets of an announcement in the reader's language or, like its text, in German. Every
 * other message has none.
 *
 * @param payload the raw message payload
 * @param locale the locale the chat is currently rendered in
 */
export const extractMessageTargets = (payload: unknown, locale: Locale): MessageTarget[] => {
  if (typeof payload !== 'object' || payload === null) return [];
  for (const translation of localizedEntriesOf(payload, locale)) {
    if (typeof translation !== 'object' || translation === null) continue;
    const targets = (translation as Record<string, unknown>)['targets'];
    return Array.isArray(targets) ? targets.filter((target) => isMessageTarget(target)) : [];
  }
  return [];
};

/**
 * The id of the forum post an announcement points to, the same in every language.
 *
 * @param payload the raw message payload
 * @param locale the locale the chat is currently rendered in
 */
export const extractMessageForumPost = (payload: unknown, locale: Locale): string | undefined => {
  if (typeof payload !== 'object' || payload === null) return undefined;
  const entry = localizedEntryOf(payload, locale);
  if (typeof entry !== 'object' || entry === null) return undefined;
  const forumPost = (entry as Record<string, unknown>)['forumPost'];
  return typeof forumPost === 'string' && forumPost !== '' ? forumPost : undefined;
};
