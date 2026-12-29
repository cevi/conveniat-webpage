import type { PublishingStatusType } from '@/features/payload-cms/payload-cms/components/multi-lang-publishing/type';
import type { RawStory } from '@/features/story/api/published-story';
import type {
  RawStoryChallenge,
  RawStoryEvent,
  RawStoryFigure,
} from '@/features/story/api/story-visibility';
import { idOf, visibleStoryAt } from '@/features/story/api/story-visibility';
import { storyDayKeyOf } from '@/features/story/utils/story-time';
import { campInstantOf } from '@/utils/camp-clock';

/** The column of the backstory, before the first day. */
export const PROLOGUE_COLUMN = 'prologue';

export interface BoardCard {
  collection: 'story-events' | 'story-figures' | 'story-challenges';
  id: string;
  title: string;
  /** the figure's name, for a section of what is known about it */
  figureName?: string;
  visibleFrom: string | undefined;
  /** in the app from its time on; what is not published stays hidden, whatever its time */
  isPublished: boolean;
  /** Leitende see it at the moment the board shows */
  isVisible: boolean;
  /** published, and changed since in a language that is published */
  hasUnpublishedChanges: boolean;
  linkedBlocks: number;
  figureNames: string[];
}

export interface BoardBlock {
  id: string;
  title: string;
  time: string;
  /** titles of the events that link the block */
  storyTitles: string[];
  /** what a new event for this block starts with */
  newEvent: { day: string; visibleFrom: string | undefined };
}

export interface BoardColumn {
  key: string;
  blocks: BoardBlock[];
  events: BoardCard[];
  figureNews: BoardCard[];
  challenges: BoardCard[];
}

/** An entry as the story team last saved it, published or not. */
type Draft<Entry> = Entry & { publishingStatus?: unknown };

const hasUnpublishedChanges = ({ publishingStatus }: Draft<object>): boolean =>
  Object.values((publishingStatus ?? {}) as PublishingStatusType).some(
    ({ published, pendingChanges }) => published && pendingChanges,
  );

export interface RawScheduleBlock {
  id: string;
  title?: string | null;
  timeslot?: { date?: string | null; time?: string | null } | null;
}

const byTime = (a: BoardCard, b: BoardCard): number =>
  (a.visibleFrom ?? '').localeCompare(b.visibleFrom ?? '');

/** Minutes past midnight of `HH:mm`, or `undefined`. */
const minutesOf = (time: string | undefined): number | undefined => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time?.trim() ?? '');
  if (match === null) return undefined;
  return Number(match[1]) * 60 + Number(match[2]);
};

/** A quarter of an hour after the block ends: when its event should appear. */
const suggestedVisibleFrom = (dayKey: string, time: string): string | undefined => {
  const end = minutesOf(time.split('-')[1]);
  if (end === undefined) return undefined;
  return campInstantOf(dayKey, end + 15)?.toISOString();
};

/** The most day columns the programme's range opens, against a stray date years away. */
const MAX_PROGRAMME_DAYS = 31;

/** The camp days from `first` to `last`, both `YYYY-MM-DD`, at most `MAX_PROGRAMME_DAYS`. */
const daysBetween = (first: string, last: string): string[] => {
  const days: string[] = [];
  // noon UTC is the same calendar day in Zurich all year
  for (
    let day = new Date(`${first}T12:00:00.000Z`);
    days.length < MAX_PROGRAMME_DAYS && day.toISOString().slice(0, 10) <= last;
    day = new Date(day.getTime() + 24 * 60 * 60 * 1000)
  ) {
    days.push(day.toISOString().slice(0, 10));
  }
  return days;
};

/**
 * The Story-Board: one column per camp day, the backstory first, with the Rollenspiel blocks of
 * the programme, the events, the news about figures and the challenges of each day. The cards show
 * the drafts, which is what the story team works on. `asOf` is the moment the board pretends it is:
 * what Leitende would see then comes from the `published` story, by the rules of the app.
 */
export const buildStoryBoard = ({
  events,
  figures,
  challenges,
  published,
  blocks,
  programmeDates,
  asOf,
}: {
  events: Draft<RawStoryEvent>[];
  figures: Draft<RawStoryFigure>[];
  challenges: Draft<RawStoryChallenge>[];
  published: RawStory;
  blocks: RawScheduleBlock[];
  /** the dates of the programme's first and last block: every day between gets a column */
  programmeDates?: { first: string | null | undefined; last: string | null | undefined };
  asOf: Date;
}): BoardColumn[] => {
  const columns = new Map<string, BoardColumn>();
  const column = (key: string): BoardColumn => {
    let found = columns.get(key);
    if (found === undefined) {
      found = { key, blocks: [], events: [], figureNews: [], challenges: [] };
      columns.set(key, found);
    }
    return found;
  };
  // the backstory and every day of the programme have their column, so an empty board has
  // somewhere to start each kind of card
  column(PROLOGUE_COLUMN);
  const programmeStart = storyDayKeyOf(programmeDates?.first);
  const programmeEnd = storyDayKeyOf(programmeDates?.last);
  if (programmeStart !== undefined && programmeEnd !== undefined) {
    for (const day of daysBetween(programmeStart, programmeEnd)) column(day);
  }
  const visible = visibleStoryAt(published, asOf);
  const publishedById = new Map(
    [...published.events, ...published.figures, ...published.challenges].map((entry) => [
      entry.id,
      entry,
    ]),
  );
  const visibleIds = new Set(
    [
      ...visible.events,
      ...visible.figures,
      ...visible.challenges,
      ...visible.figures.flatMap((figure) => figure.knowledge),
    ].map(({ id }) => id),
  );
  const publishedSections = new Map(
    published.figures
      .flatMap((figure) => figure.knowledge ?? [])
      .map((section) => [section.id ?? '', section]),
  );
  /** What a card says of its entry; the time is the one that counts in the app. */
  const stateOf = (
    entry: Draft<{ id: string; visibleFrom?: string | null }>,
  ): Pick<BoardCard, 'visibleFrom' | 'isPublished' | 'isVisible' | 'hasUnpublishedChanges'> => {
    const live = publishedById.get(entry.id);
    return {
      visibleFrom: (live ?? entry).visibleFrom ?? undefined,
      isPublished: live !== undefined,
      isVisible: visibleIds.has(entry.id),
      hasUnpublishedChanges: live !== undefined && hasUnpublishedChanges(entry),
    };
  };

  const figureName = new Map(figures.map((figure) => [figure.id, figure.name ?? '']));
  const namesOf = (references: RawStoryEvent['figures']): string[] =>
    (references ?? []).flatMap((reference) => figureName.get(idOf(reference) ?? '') ?? []);

  for (const event of events) {
    const key = event.isPrologue === true ? PROLOGUE_COLUMN : storyDayKeyOf(event.day);
    if (key === undefined) continue;
    column(key).events.push({
      collection: 'story-events',
      id: event.id,
      title: event.title ?? '',
      ...stateOf(event),
      linkedBlocks: (event.scheduleEntries ?? []).length,
      figureNames: namesOf(event.figures),
    });
  }

  const eventById = new Map(events.map((event) => [event.id, event]));
  /** The column of an event: the backstory's, or its camp day. */
  const columnOfEvent = (event: RawStoryEvent | undefined): string | undefined => {
    if (event === undefined) return undefined;
    return event.isPrologue === true ? PROLOGUE_COLUMN : storyDayKeyOf(event.day);
  };
  for (const figure of figures) {
    // a figure first appears with the earliest event it is part of, else on its own date
    const firstEvent = events
      .filter((event) => (event.figures ?? []).some((reference) => idOf(reference) === figure.id))
      .sort((a, b) => (a.visibleFrom ?? '').localeCompare(b.visibleFrom ?? ''))[0];
    const firstDay = columnOfEvent(firstEvent) ?? storyDayKeyOf(figure.visibleFrom);
    if (firstDay !== undefined) {
      column(firstDay).figureNews.push({
        collection: 'story-figures',
        id: figure.id,
        title: figure.role ?? '',
        figureName: figure.name ?? '',
        ...stateOf(figure),
        linkedBlocks: 0,
        figureNames: [],
      });
    }
    for (const section of figure.knowledge ?? []) {
      const event = eventById.get(idOf(section.event) ?? '');
      // a section without a time and an event is part of the profile
      if (event === undefined && (section.visibleFrom ?? undefined) === undefined) continue;
      const visibleFrom = section.visibleFrom ?? event?.visibleFrom ?? figure.visibleFrom;
      const day = columnOfEvent(event) ?? storyDayKeyOf(visibleFrom);
      if (day === undefined) continue;
      column(day).figureNews.push({
        collection: 'story-figures',
        id: figure.id,
        title: section.text ?? '',
        figureName: figure.name ?? '',
        visibleFrom: visibleFrom ?? undefined,
        isPublished: publishedSections.has(section.id ?? ''),
        isVisible: visibleIds.has(section.id ?? ''),
        // said once, on the card of the figure
        hasUnpublishedChanges: false,
        linkedBlocks: 0,
        figureNames: [],
      });
    }
  }

  for (const challenge of challenges) {
    const key = storyDayKeyOf(challenge.day) ?? storyDayKeyOf(challenge.visibleFrom);
    if (key === undefined) continue;
    column(key).challenges.push({
      collection: 'story-challenges',
      id: challenge.id,
      title: challenge.title ?? '',
      ...stateOf(challenge),
      linkedBlocks: (challenge.scheduleEntries ?? []).length,
      figureNames: figureName.has(idOf(challenge.from) ?? '')
        ? [figureName.get(idOf(challenge.from) ?? '') ?? '']
        : [],
    });
  }

  for (const block of blocks) {
    const dayKey = storyDayKeyOf(block.timeslot?.date);
    if (dayKey === undefined) continue;
    const time = block.timeslot?.time ?? '';
    column(dayKey).blocks.push({
      id: block.id,
      title: block.title ?? '',
      time: time.replace(' - ', '–'),
      storyTitles: events
        .filter((event) => (event.scheduleEntries ?? []).some((entry) => idOf(entry) === block.id))
        .map((event) => event.title ?? ''),
      newEvent: {
        day: block.timeslot?.date ?? '',
        visibleFrom: suggestedVisibleFrom(dayKey, time),
      },
    });
  }

  for (const entry of columns.values()) {
    entry.events.sort(byTime);
    entry.figureNews.sort(byTime);
    entry.challenges.sort(byTime);
    entry.blocks.sort((a, b) => a.time.localeCompare(b.time));
  }

  return [...columns.values()].sort((a, b) => {
    if (a.key === PROLOGUE_COLUMN) return -1;
    if (b.key === PROLOGUE_COLUMN) return 1;
    return a.key.localeCompare(b.key);
  });
};
