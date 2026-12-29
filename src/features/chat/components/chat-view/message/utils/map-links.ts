import { environmentVariables } from '@/config/environment-variables';
import { localizedPayloadOf } from '@/features/chat/components/chat-view/message/utils/localized-payload';
import { messageTextOf } from '@/features/chat/components/chat-view/message/utils/message-editing';
import type { Locale } from '@/types/types';
import { isStaticTranslationString } from '@/utils/type-guards';

// An address or a path, up to a space or the bracket closing a markdown link. The punctuation
// and formatting marks after it belong to the sentence.
const linkRegex = /(?:https?:\/\/|(?<![^\s(])\/)[^\s)]*[^\s).,;:!?*_~]/g;

const mapPathRegex = /^\/(?:(?:de|en|fr)\/)?app\/map\/?$/;

/** The place a link to the camp map names; undefined for every other link. */
const locationIdOf = (link: string): string | undefined => {
  try {
    const host = new URL(environmentVariables.NEXT_PUBLIC_APP_HOST_URL);
    const url = new URL(link, host);
    if (url.origin !== host.origin || !mapPathRegex.test(url.pathname)) return undefined;
    const locationId = url.searchParams.get('locationId') ?? '';
    return locationId === '' ? undefined : locationId;
  } catch {
    // people type things that only look like an address
    return undefined;
  }
};

/** The text of a message in the reader's language, as `formatMessageContent` picks it. */
export const localizedMessageTextOf = (payload: unknown, locale: Locale): string | undefined =>
  messageTextOf(
    (isStaticTranslationString(payload)
      ? localizedPayloadOf(payload, locale)
      : payload) as Parameters<typeof messageTextOf>[0],
  );

/**
 * The places a text links to on the camp map, each once and in the order they are named: as a
 * full address of this deployment, as a path, or as the target of a markdown link.
 */
export const extractMapLinkLocationIds = (text: string): string[] => {
  // most messages link to no place, and are done here
  if (!text.includes('locationId=')) return [];
  const locationIds = (text.match(linkRegex) ?? [])
    .map((link) => locationIdOf(link))
    .filter((locationId) => locationId !== undefined);
  return [...new Set(locationIds)];
};

/**
 * The text without the bare addresses of places that a card already shows. At the end of a line
 * the address goes; within a sentence the name of the place stands in for it, so the sentence
 * stays whole. Markdown links keep the words their writer gave them.
 *
 * @param text the text of the message
 * @param titles the names of the shown places by their id
 */
export const replaceMapLinks = (text: string, titles: ReadonlyMap<string, string>): string =>
  text
    .split('\n')
    .flatMap((line) => {
      const replaced = line.replaceAll(linkRegex, (link: string, offset: number) => {
        if (line.slice(0, offset).endsWith('](')) return link;
        const title = titles.get(locationIdOf(link) ?? '');
        if (title === undefined) return link;
        return line.slice(offset + link.length).trim() === '' ? '' : title;
      });
      if (replaced === line) return [line];
      return replaced.trim() === '' ? [] : [replaced.trimEnd()];
    })
    .join('\n')
    .trim();
