/**
 * @jest-environment node
 */

const findByID = jest.fn();
const find = jest.fn();

jest.mock('payload', () => ({
  getPayload: jest.fn(() => Promise.resolve({ findByID, find })),
}));
jest.mock('@payload-config', () => ({}), { virtual: true });

const readFeatureFlag = jest.fn();
jest.mock('@/lib/read-feature-flags', () => ({
  readFeatureFlag: (name: string): unknown => readFeatureFlag(name),
}));

const hasAccessToThisUser = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  EDITOR_ROLES: ['editor'],
  hasAccessToThisUser: (arguments_: unknown): unknown => hasAccessToThisUser(arguments_),
}));

jest.mock('@/features/payload-cms/payload-cms/collections/camp-schedule-entry-collection', () => ({
  LEADER_NOTES_CONTEXT: 'scheduleLeaderNotes',
  hasLeaderNotes: (leaders: { safety?: string }): boolean => leaders.safety !== undefined,
}));

const getHofDirectory = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/hof-directory', () => ({
  getHofDirectory: (): unknown => getHofDirectory(),
}));

jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));

import {
  getLeaderNotesByEntry,
  getLeaderNotesOfEntry,
  getQuartiereOfViewer,
} from '@/features/schedule/api/viewer';

const viewer = { uuid: 'user-1', group_ids: [] };
const notes = { safety: 'Gutes Schuhwerk.' };

/** The registrations Cevi.DB knows of one person, as the billing keeps them. */
const registeredAs = (...roleTypes: (string | null)[]): void => {
  find.mockResolvedValue({ docs: roleTypes.map((roleType) => ({ roleType })) });
};

beforeEach(() => {
  jest.clearAllMocks();
  hasAccessToThisUser.mockReturnValue(false);
  readFeatureFlag.mockResolvedValue(false);
  findByID.mockImplementation(({ collection }: { collection: string }) =>
    Promise.resolve(
      collection === 'users' ? { cevi_db_uuid: 4711, hoefe: ['hof-1'] } : { leaders: notes },
    ),
  );
});

describe('getLeaderNotesOfEntry', () => {
  it('hands the notes to somebody registered as a Hilfsleiter:in', async () => {
    registeredAs('Event::Role::AssistantLeader');

    await expect(getLeaderNotesOfEntry(viewer, 'entry-1', 'de')).resolves.toEqual(notes);
  });

  it('keeps them from a participant, and never reads the block for one', async () => {
    registeredAs('Event::Camp::Role::Participant');

    await expect(getLeaderNotesOfEntry(viewer, 'entry-1', 'de')).resolves.toBeUndefined();
    expect(findByID).not.toHaveBeenCalledWith(
      expect.objectContaining({ collection: 'camp-schedule-entry' }),
    );
  });

  it('does not make a leader of somebody whose registration has no role', async () => {
    registeredAs(null, '');

    await expect(getLeaderNotesOfEntry(viewer, 'entry-1', 'de')).resolves.toBeUndefined();
  });

  it('keeps them from somebody who is not registered for the camp at all', async () => {
    registeredAs();

    await expect(getLeaderNotesOfEntry(viewer, 'entry-1', 'de')).resolves.toBeUndefined();
  });

  it('hands them to an editor, who needs no registration', async () => {
    hasAccessToThisUser.mockReturnValue(true);

    await expect(getLeaderNotesOfEntry(viewer, 'entry-1', 'de')).resolves.toEqual(notes);
    expect(find).not.toHaveBeenCalled();
  });
});

/** What `payload.find` answers: the registrations, or the blocks with their notes. */
const programmeFor = (roleType: string): void => {
  find.mockImplementation(({ collection }: { collection: string }) =>
    Promise.resolve({
      docs:
        collection === 'camp-schedule-entry'
          ? [{ id: 'entry-1', leaders: notes }, { id: 'entry-2', leaders: {} }, { id: 'entry-3' }]
          : [{ roleType }],
    }),
  );
};
const readsOfTheProgramme = (): unknown[] =>
  find.mock.calls.filter(
    ([{ collection }]: [{ collection: string }]) => collection === 'camp-schedule-entry',
  );

describe('getLeaderNotesByEntry', () => {
  it('hands a leader the notes of every block that has some, in one read', async () => {
    programmeFor('Event::Role::AssistantLeader');

    await expect(getLeaderNotesByEntry(viewer, 'de')).resolves.toEqual({ 'entry-1': notes });
    expect(readsOfTheProgramme()).toHaveLength(1);
  });

  it('keeps them from a participant, and never reads the programme for one', async () => {
    programmeFor('Event::Camp::Role::Participant');

    await expect(getLeaderNotesByEntry(viewer, 'de')).resolves.toBeUndefined();
    expect(readsOfTheProgramme()).toHaveLength(0);
  });
});

describe('getQuartiereOfViewer', () => {
  beforeEach(() => {
    getHofDirectory.mockResolvedValue(
      new Map([['hof-1', { name: 'Cevi Uster', quartier: { id: 'q3', name: 'Quartier 3' } }]]),
    );
  });

  it('finds the Quartier through the Hof of the registration', async () => {
    await expect(getQuartiereOfViewer(viewer)).resolves.toEqual([{ id: 'q3', name: 'Quartier 3' }]);
  });

  it('is empty for a guest, so the programme shows the whole camp', async () => {
    await expect(getQuartiereOfViewer()).resolves.toEqual([]);
  });

  it('is empty while the camp keeps the allocation to itself', async () => {
    readFeatureFlag.mockResolvedValue(true);

    await expect(getQuartiereOfViewer(viewer)).resolves.toEqual([]);
  });

  it('is empty for a user Payload no longer has', async () => {
    findByID.mockResolvedValue(null);

    await expect(getQuartiereOfViewer(viewer)).resolves.toEqual([]);
  });
});
