import { buildStoryBoard, PROLOGUE_COLUMN } from '@/features/story/payload-cms/story-board-data';

const emptyBoard = (programmeDates?: {
  first: string | null | undefined;
  last: string | null | undefined;
}): string[] =>
  buildStoryBoard({
    events: [],
    figures: [],
    challenges: [],
    published: { events: [], figures: [], challenges: [] },
    blocks: [],
    ...(programmeDates === undefined ? {} : { programmeDates }),
    asOf: new Date('2027-07-20T12:00:00.000Z'),
  }).map((column) => column.key);

describe('the Story-Board before the story team wrote anything', () => {
  it('has a column for the backstory and for every day of the programme', () => {
    expect(
      emptyBoard({ first: '2027-07-24T12:00:00.000Z', last: '2027-07-27T12:00:00.000Z' }),
    ).toEqual([PROLOGUE_COLUMN, '2027-07-24', '2027-07-25', '2027-07-26', '2027-07-27']);
  });

  it('has only the backstory while there is no programme', () => {
    expect(emptyBoard()).toEqual([PROLOGUE_COLUMN]);
    expect(emptyBoard({ first: undefined, last: undefined })).toEqual([PROLOGUE_COLUMN]);
  });

  it('opens no more than a month of days for a stray date', () => {
    expect(
      emptyBoard({ first: '2027-07-24T12:00:00.000Z', last: '2029-01-01T12:00:00.000Z' }),
    ).toHaveLength(1 + 31);
  });
});

const NOW = new Date('2027-07-26T12:00:00.000Z');
const event = {
  id: 'e1',
  title: 'Der Brunnen versiegt',
  day: '2027-07-25T10:00:00.000Z',
  visibleFrom: '2027-07-25T18:00:00.000Z',
};
const PUBLISHED = { published: true, pendingChanges: false };
const UNPUBLISHED = { published: false, pendingChanges: false };

/** The card of an event the story team last saved like `draft`, with `live` in the app. */
const cardOf = (draft: object, live: (typeof event)[]): unknown =>
  buildStoryBoard({
    events: [{ ...event, ...draft }],
    figures: [],
    challenges: [],
    published: { events: live, figures: [], challenges: [] },
    blocks: [],
    asOf: NOW,
  }).flatMap((column) => column.events)[0];

describe('what a card of the Story-Board says about its entry', () => {
  it('a draft is on the board, but nobody sees it even after its time', () => {
    expect(cardOf({ publishingStatus: { de: UNPUBLISHED } }, [])).toMatchObject({
      title: 'Der Brunnen versiegt',
      isPublished: false,
      isVisible: false,
      hasUnpublishedChanges: false,
    });
  });

  it('a published entry is visible once its time has come', () => {
    const later = { ...event, visibleFrom: '2027-07-28T18:00:00.000Z' };
    expect(cardOf({}, [event])).toMatchObject({ isPublished: true, isVisible: true });
    expect(cardOf(later, [later])).toMatchObject({ isPublished: true, isVisible: false });
  });

  it('shows the time that counts in the app and says that a change waits', () => {
    const draft = {
      title: 'Der Brunnen ist leer',
      visibleFrom: '2027-07-29T18:00:00.000Z',
      publishingStatus: { de: { published: true, pendingChanges: true } },
    };
    expect(cardOf(draft, [event])).toMatchObject({
      title: 'Der Brunnen ist leer',
      visibleFrom: event.visibleFrom,
      hasUnpublishedChanges: true,
    });
  });

  it('does not count a language that is not published as a change', () => {
    const publishingStatus = { de: PUBLISHED, fr: { published: false, pendingChanges: true } };
    expect(cardOf({ publishingStatus }, [event])).toMatchObject({ hasUnpublishedChanges: false });
  });
});
