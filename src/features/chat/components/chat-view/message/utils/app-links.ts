import { environmentVariables } from '@/config/environment-variables';
import { localizedEntryOf } from '@/features/chat/components/chat-view/message/utils/localized-payload';
import { messageTextOf } from '@/features/chat/components/chat-view/message/utils/message-editing';
import type { Locale } from '@/types/types';
import { isStaticTranslationString } from '@/utils/type-guards';

// An address or a path, up to a space or the bracket closing a markdown link. The punctuation
// and formatting marks after it belong to the sentence.
const linkRegex = /(?:https?:\/\/|(?<![^\s(])\/)[^\s)]*[^\s).,;:!?*_~]/g;

/** What a link into the app can name: a place on the camp map, a programme block or a shift. */
export type AppLinkKind = 'place' | 'block' | 'shift';

export interface AppLink {
  kind: AppLinkKind;
  id: string;
}

const pages: Record<string, { kind: AppLinkKind; parameter: string }> = {
  map: { kind: 'place', parameter: 'locationId' },
  schedule: { kind: 'block', parameter: 'id' },
  'helper-portal': { kind: 'shift', parameter: 'id' },
};

const appPathRegex = /^\/(?:(?:de|en|fr)\/)?app\/([a-z-]+)\/?$/;

/** A key for one target, as two kinds of targets may share an id. */
export const appLinkKey = ({ kind, id }: { kind: string; id: string }): string => `${kind}/${id}`;

/** What a link into the app names; undefined for every other link. */
const appLinkOf = (link: string): AppLink | undefined => {
  try {
    const host = new URL(environmentVariables.NEXT_PUBLIC_APP_HOST_URL);
    const url = new URL(link, host);
    const page = pages[appPathRegex.exec(url.pathname)?.[1] ?? ''];
    if (url.origin !== host.origin || page === undefined) return undefined;
    const id = url.searchParams.get(page.parameter) ?? '';
    return id === '' ? undefined : { kind: page.kind, id };
  } catch {
    // people type things that only look like an address
    return undefined;
  }
};

/** The text of a message in the reader's language, as `formatMessageContent` picks it. */
export const localizedMessageTextOf = (payload: unknown, locale: Locale): string | undefined =>
  messageTextOf(
    (isStaticTranslationString(payload)
      ? localizedEntryOf(payload, locale)
      : payload) as Parameters<typeof messageTextOf>[0],
  );

/**
 * The places, blocks and shifts a text links to, each once and in the order they are named: as a
 * full address of this deployment, as a path, or as the target of a markdown link.
 */
export const extractAppLinks = (text: string): AppLink[] => {
  // most messages link to nothing in the app, and are done here
  if (!text.includes('/app/')) return [];
  const links = (text.match(linkRegex) ?? [])
    .map((link) => appLinkOf(link))
    .filter((link) => link !== undefined);
  return [...new Map(links.map((link) => [appLinkKey(link), link])).values()];
};

/**
 * The text with the name of its target in place of every bare address, for a line that has no
 * card below it.
 *
 * @param text the text of the message
 * @param titles the names of the known targets by their {@link appLinkKey}
 */
export const nameAppLinks = (text: string, titles: ReadonlyMap<string, string>): string =>
  text.replaceAll(linkRegex, (link: string) => {
    const target = appLinkOf(link);
    return (target === undefined ? undefined : titles.get(appLinkKey(target))) ?? link;
  });

/**
 * The text without the bare addresses that a card already shows. At the end of a line the
 * address goes; within a sentence the name of its target stands in for it, so the sentence
 * stays whole. Markdown links keep the words their writer gave them.
 *
 * @param text the text of the message
 * @param titles the names of the shown targets by their {@link appLinkKey}
 */
export const replaceAppLinks = (text: string, titles: ReadonlyMap<string, string>): string =>
  text
    .split('\n')
    .flatMap((line) => {
      const replaced = line.replaceAll(linkRegex, (link: string, offset: number) => {
        if (line.slice(0, offset).endsWith('](')) return link;
        const target = appLinkOf(link);
        const title = target === undefined ? undefined : titles.get(appLinkKey(target));
        if (title === undefined) return link;
        return line.slice(offset + link.length).trim() === '' ? '' : title;
      });
      if (replaced === line) return [line];
      return replaced.trim() === '' ? [] : [replaced.trimEnd()];
    })
    .join('\n')
    .trim();
