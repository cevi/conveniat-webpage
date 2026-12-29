import { localizedEntriesOf } from '@/features/chat/components/chat-view/message/utils/localized-payload';
import type { Locale } from '@/types/types';
import type { QuartierLabel } from '@/utils/quartier-names';

/** Whom an announcement is for, as stored inside its message payload. */
export interface MessageAudience {
  quartiere: QuartierLabel[];
  /** The names of the Höfe and groups. */
  names: string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toQuartierLabel = (value: Record<string, unknown>): QuartierLabel => ({
  name: typeof value['name'] === 'string' ? value['name'] : undefined,
  number: typeof value['number'] === 'number' ? value['number'] : undefined,
  rufname: typeof value['rufname'] === 'string' ? value['rufname'] : undefined,
});

/**
 * Reads whom an announcement limited its push to from its payload, in the language of the reader
 * or, like the text, in another one. Undefined for an announcement to its whole channel and for
 * every other message.
 */
export const extractMessageAudience = (
  payload: unknown,
  locale: Locale,
): MessageAudience | undefined => {
  if (!isRecord(payload)) return undefined;
  for (const candidate of localizedEntriesOf(payload, locale)) {
    if (!isRecord(candidate) || !isRecord(candidate['audience'])) continue;
    const { quartiere, names } = candidate['audience'];
    const audience: MessageAudience = {
      quartiere: Array.isArray(quartiere)
        ? quartiere.filter((entry) => isRecord(entry)).map((entry) => toQuartierLabel(entry))
        : [],
      names: Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [],
    };
    return audience.quartiere.length + audience.names.length === 0 ? undefined : audience;
  }
  return undefined;
};
