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
 * The targets of an announcement in the reader's language, or in one it was written in. Every
 * other message has none.
 *
 * @param payload the raw message payload
 * @param locale the locale the chat is currently rendered in
 */
export const extractMessageTargets = (payload: unknown, locale: Locale): MessageTarget[] => {
  if (typeof payload !== 'object' || payload === null) return [];
  const translations = payload as Record<string, unknown>;
  for (const language of [locale, 'en', 'de', 'fr']) {
    const translation = translations[language];
    if (typeof translation !== 'object' || translation === null) continue;
    const targets = (translation as Record<string, unknown>)['targets'];
    return Array.isArray(targets) ? targets.filter((target) => isMessageTarget(target)) : [];
  }
  return [];
};
