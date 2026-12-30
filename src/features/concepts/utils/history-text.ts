import type { ConceptTextKey } from '@/features/concepts/texts';
import { conceptText, entryAuthor, formatConceptDateTime } from '@/features/concepts/texts';
import type { ConceptHistoryEvent, ConceptHistoryStop } from '@/features/concepts/types';
import type { Locale } from '@/types/types';

/** With more topics than this only their number is said. */
const NAMED_TOPICS = 3;

const STOP_TEXTS = {
  start: 'stopStart',
  published: 'stopPublished',
  restored: 'stopRestored',
  textChanged: 'stopTextChanged',
  topicsAdded: 'stopTopicsAdded',
  topicsRemoved: 'stopTopicsRemoved',
  outlineChanged: 'stopOutlineChanged',
  answered: 'stopAnswered',
  commented: 'stopCommented',
  replied: 'stopReplied',
  entryChanged: 'stopEntryChanged',
  entryDeleted: 'stopEntryDeleted',
  settled: 'stopSettled',
  reopened: 'stopReopened',
  taskDone: 'stopTaskDone',
  taskReopened: 'stopTaskReopened',
} as const satisfies Record<ConceptHistoryEvent, ConceptTextKey>;

/** How a point is drawn: a change of the concept, something readers wrote, or a tick of theirs. */
export type StopKind = 'text' | 'reader' | 'tick';

export const kindOfStop = ({ event }: Pick<ConceptHistoryStop, 'event'>): StopKind => {
  switch (event) {
    case 'answered':
    case 'commented':
    case 'replied':
    case 'entryChanged':
    case 'entryDeleted': {
      return 'reader';
    }
    case 'settled':
    case 'reopened':
    case 'taskDone':
    case 'taskReopened': {
      return 'tick';
    }
    default: {
      return 'text';
    }
  }
};

export const quoted = (text: string, locale: Locale): string =>
  conceptText('quoted', locale, { text });

const topicsText = (topics: ConceptHistoryStop['topics'], locale: Locale): string => {
  if (topics.length === 0) return conceptText('thePage', locale);
  if (topics.length > NAMED_TOPICS) return conceptText('manyTopics', locale, { n: topics.length });
  return new Intl.ListFormat(`${locale}-CH`).format(
    topics.map(({ title }) => quoted(title, locale)),
  );
};

/** What happened at a point of the history, in one sentence. */
export const stopText = (stop: ConceptHistoryStop, locale: Locale): string => {
  const { event, by, isGuest, isViaClaude, topics, item, restoredFrom } = stop;
  const name =
    by === undefined ? conceptText('somebody', locale) : entryAuthor({ by, isViaClaude }, locale);
  const n = item?.number ?? '';
  const itemText =
    item?.kind === 'question' && item.number === undefined
      ? conceptText('formerQuestion', locale)
      : conceptText(item?.kind === 'question' ? 'question' : 'pin', locale, { n });
  return conceptText(STOP_TEXTS[event], locale, {
    name: isGuest ? `${name} (${conceptText('guest', locale)})` : name,
    topics: topicsText(topics, locale),
    n,
    item: itemText,
    date: restoredFrom === undefined ? '' : formatConceptDateTime(restoredFrom, locale),
  });
};
