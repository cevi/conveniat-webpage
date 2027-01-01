/* eslint-disable @typescript-eslint/unbound-method */
jest.mock('@/lib/hitobito', () => ({
  HITOBITO_CONFIG: { baseUrl: 'http://mock', apiToken: 'mock' },
}));
jest.mock('@/features/billing/adapters/hitobito-service.adapter', () => ({}));
jest.mock('@/features/billing/adapters/payload-settings.adapter', () => ({}));

import type { HitobitoServicePort } from '@/features/billing/ports/hitobito-service.port';
import type { SettingsPort } from '@/features/billing/ports/settings.port';
import type { PopulateSubeventsProgress } from '@/features/billing/services/populate-subevents';
import { populateSubeventsUseCase } from '@/features/billing/services/populate-subevents';
import type { HofAddressManager } from '@/features/billing/types';
import type { Hof } from '@/features/payload-cms/payload-types';

/** A stored Hof, with only what the merge looks at. */
const storedHof = (hof: Partial<Hof> & Pick<Hof, 'groupId'>): Hof =>
  ({ id: `hof-${hof.groupId}`, name: `Hof ${hof.groupId}`, events: [], ...hof }) as Hof;

/** An Adressverwalter as Cevi.DB lists them. */
const manager = (email: string): HofAddressManager => ({ name: `Name of ${email}`, email });

// Typed rather than bare `jest.fn()`, so that reading an attribute off a recorded call is not
// an `any` access.
const logLevel = (): jest.Mock<void, [string, Record<string, unknown>?]> =>
  jest.fn<void, [string, Record<string, unknown>?]>();

const groups = (...ids: string[]): { id: string; name: string }[] =>
  ids.map((id) => ({ id, name: `Hof ${id}` }));

describe('populateSubeventsUseCase', () => {
  let mockHitobitoService: jest.Mocked<HitobitoServicePort>;
  let mockSettingsRepo: jest.Mocked<SettingsPort>;
  const mockLogger = {
    debug: logLevel(),
    info: logLevel(),
    warn: logLevel(),
    error: logLevel(),
  };

  beforeEach(() => {
    mockHitobitoService = {
      fetchParticipations: jest.fn(),
      fetchListedParticipationIds: jest.fn(),
      fetchParticipationAnswers: jest.fn(),
      fetchSubgroups: jest.fn(),
      fetchEventsForGroup: jest.fn(),
      fetchAddressManagers: jest.fn().mockResolvedValue([]),
      updateParticipationAnswer: jest.fn(),
      markParticipationPaid: jest.fn(),
    };

    mockSettingsRepo = {
      getBillSettings: jest.fn(),
      getRegistrationManagement: jest.fn(),
      getHoefe: jest.fn().mockResolvedValue([]),
      getHofEvents: jest.fn(),
      upsertHoefe: jest.fn(),
      deleteUnreferencedHoefe: jest.fn().mockResolvedValue([]),
      addMissingHofRegions: jest.fn().mockResolvedValue([]),
      updateNextReferenceNumber: jest.fn(),
    };

    jest.clearAllMocks();
  });

  it('reports progress per batch and streams the newly discovered events', async () => {
    // Four subgroups: with a concurrency limit of 3 that is two batches.
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1', '2', '3', '4'));
    const eventsPerGroup: Record<string, Array<{ id: string; name: string }>> = {
      '2': [
        { id: 'e-2', name: 'Hauptlager conveniat27 Bern' },
        { id: 'e-x', name: 'Sommerlager 2027' },
      ],
      '4': [{ id: 'e-4', name: 'conveniat27 Zürich' }],
    };
    mockHitobitoService.fetchEventsForGroup.mockImplementation((groupId: string) =>
      Promise.resolve(eventsPerGroup[groupId] ?? []),
    );

    const progress: PopulateSubeventsProgress[] = [];
    const result = await populateSubeventsUseCase(
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
      (update) => {
        progress.push(update);
      },
    );

    // One initial frame plus one per batch.
    expect(progress.map((p) => p.processedGroups)).toEqual([0, 3, 4]);
    expect(progress.every((p) => p.totalGroups === 4)).toBe(true);

    // Non-matching events are filtered out, and each frame only carries its own batch.
    expect(progress[1]?.foundEvents.map((event) => event.eventName)).toEqual([
      'Hauptlager conveniat27 Bern',
    ]);
    expect(progress[2]?.foundEvents.map((event) => event.eventName)).toEqual([
      'conveniat27 Zürich',
    ]);

    expect(result.count).toBe(2);
    expect(result.newEvents).toEqual([
      {
        eventId: 'e-2',
        eventName: 'Hauptlager conveniat27 Bern',
        groupId: '2',
        addressManagerEmails: '',
      },
      {
        eventId: 'e-4',
        eventName: 'conveniat27 Zürich',
        groupId: '4',
        addressManagerEmails: '',
      },
    ]);

    // Only the groups that actually run a matching event are asked for their managers,
    // and each of them exactly once.
    expect(mockHitobitoService.fetchAddressManagers.mock.calls.flat()).toEqual(['2', '4']);
  });

  it('creates one Hof per group, named after its first event', async () => {
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('2'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
      { id: 'e-2', name: 'Hauptlager conveniat27 - Altstetten & Albisrieden' },
      { id: 'e-3', name: 'conveniat27 Altstetten Leitende' },
    ]);
    mockHitobitoService.fetchAddressManagers.mockResolvedValue([manager('av@example.com')]);

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    expect(mockSettingsRepo.upsertHoefe).toHaveBeenCalledWith([
      {
        groupId: '2',
        name: 'Altstetten & Albisrieden',
        events: [
          { eventId: 'e-3', eventName: 'conveniat27 Altstetten Leitende' },
          { eventId: 'e-2', eventName: 'Hauptlager conveniat27 - Altstetten & Albisrieden' },
        ],
        addressManagerEmails: 'av@example.com',
        addressManagers: [manager('av@example.com')],
      },
    ]);
  });

  it('keeps existing Höfe and only counts genuinely new events', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        name: 'Hof Basel',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Basel' }],
        addressManagerEmails: 'alt@example.com',
        reminderRecipientsOverride: 'chef@example.com',
      }),
    ]);

    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1', '2'));
    mockHitobitoService.fetchEventsForGroup.mockImplementation((groupId: string) =>
      Promise.resolve(
        groupId === '1'
          ? [{ id: 'e-1', name: 'conveniat27 Basel' }]
          : [{ id: 'e-2', name: 'conveniat27 Chur' }],
      ),
    );
    mockHitobitoService.fetchAddressManagers.mockImplementation((groupId: string) =>
      Promise.resolve(
        groupId === '1' ? [manager('neu@example.com'), manager('zweite@example.com')] : [],
      ),
    );

    const result = await populateSubeventsUseCase(
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    expect(result.count).toBe(1);
    expect(result.newEvents).toEqual([
      { eventId: 'e-2', eventName: 'conveniat27 Chur', groupId: '2', addressManagerEmails: '' },
    ]);
    // The flat list the button shows carries the override an editor set on the Hof.
    expect(result.allEvents).toEqual([
      {
        eventId: 'e-1',
        eventName: 'conveniat27 Basel',
        groupId: '1',
        addressManagerEmails: 'neu@example.com, zweite@example.com',
        reminderRecipientsOverride: 'chef@example.com',
      },
      { eventId: 'e-2', eventName: 'conveniat27 Chur', groupId: '2' },
    ]);
    // The override of a known Hof is not part of what the sync writes; its name is.
    expect(mockSettingsRepo.upsertHoefe).toHaveBeenCalledWith([
      {
        groupId: '1',
        name: 'Basel',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Basel' }],
        addressManagerEmails: 'neu@example.com, zweite@example.com',
        addressManagers: [manager('neu@example.com'), manager('zweite@example.com')],
      },
      {
        groupId: '2',
        name: 'Chur',
        events: [{ eventId: 'e-2', eventName: 'conveniat27 Chur' }],
        addressManagerEmails: '',
        addressManagers: [],
      },
    ]);
  });

  it('leaves a Hof the walk did not change unwritten', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        name: 'Basel',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Basel' }],
        addressManagerEmails: 'av@example.com',
        addressManagers: [{ id: 'row-1', ...manager('av@example.com') }],
      }),
    ]);
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
      { id: 'e-1', name: 'conveniat27 Basel' },
    ]);
    mockHitobitoService.fetchAddressManagers.mockResolvedValue([manager('av@example.com')]);

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    expect(mockSettingsRepo.upsertHoefe).toHaveBeenCalledWith([]);
  });

  it('writes a Hof whose address manager changed their name in Cevi.DB', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Basel' }],
        addressManagerEmails: 'av@example.com',
        addressManagers: [{ id: 'row-1', name: 'Alter Name', email: 'av@example.com' }],
      }),
    ]);
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
      { id: 'e-1', name: 'conveniat27 Basel' },
    ]);
    mockHitobitoService.fetchAddressManagers.mockResolvedValue([manager('av@example.com')]);

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    const [writes] = mockSettingsRepo.upsertHoefe.mock.calls[0] ?? [];
    expect(writes?.map((write) => write.addressManagers)).toEqual([[manager('av@example.com')]]);
  });

  it('leaves a Hof unwritten whose address manager has no name on either side', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        name: 'Basel',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Basel' }],
        addressManagerEmails: 'av@example.com',
        addressManagers: [{ id: 'row-1', name: null, email: 'av@example.com' }],
      }),
    ]);
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
      { id: 'e-1', name: 'conveniat27 Basel' },
    ]);
    mockHitobitoService.fetchAddressManagers.mockResolvedValue([
      { name: '', email: 'av@example.com' },
    ]);

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    expect(mockSettingsRepo.upsertHoefe).toHaveBeenCalledWith([]);
  });

  it('writes the names to a Hof synced before they were kept', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        name: 'Basel',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Basel' }],
        addressManagerEmails: 'av@example.com',
      }),
    ]);
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
      { id: 'e-1', name: 'conveniat27 Basel' },
    ]);
    mockHitobitoService.fetchAddressManagers.mockResolvedValue([manager('av@example.com')]);

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    expect(mockSettingsRepo.upsertHoefe).toHaveBeenCalledWith([
      {
        groupId: '1',
        name: 'Basel',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Basel' }],
        addressManagerEmails: 'av@example.com',
        addressManagers: [manager('av@example.com')],
      },
    ]);
  });

  it('adopts the new name of an event and moves an event Cevi.DB now lists elsewhere', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        name: 'Hof Seuzach',
        events: [
          { eventId: 'e-1', eventName: 'conveniat27 Seuzach' },
          { eventId: 'e-9', eventName: 'conveniat27 Seuzach Leitende' },
        ],
        reminderRecipientsOverride: 'chef@example.com',
      }),
    ]);

    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1', '7'));
    mockHitobitoService.fetchEventsForGroup.mockImplementation((groupId: string) =>
      Promise.resolve(
        groupId === '1'
          ? [{ id: 'e-9', name: 'Hauptlager conveniat27 Seuzach-Welsikon Leitende' }]
          : [{ id: 'e-1', name: 'Hauptlager conveniat27 Seuzach-Welsikon' }],
      ),
    );
    mockHitobitoService.fetchAddressManagers.mockResolvedValue([manager('neu@example.com')]);

    const result = await populateSubeventsUseCase(
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    // Neither the rename nor the move is a new event, so neither is counted as one.
    expect(result.count).toBe(0);
    expect(result.allEvents).toEqual([
      {
        eventId: 'e-1',
        eventName: 'Hauptlager conveniat27 Seuzach-Welsikon',
        groupId: '7',
        addressManagerEmails: 'neu@example.com',
      },
      {
        eventId: 'e-9',
        eventName: 'Hauptlager conveniat27 Seuzach-Welsikon Leitende',
        groupId: '1',
        addressManagerEmails: 'neu@example.com',
        reminderRecipientsOverride: 'chef@example.com',
      },
    ]);
  });

  it('leaves the stored address managers alone when the Cevi.DB lookup fails', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Basel' }],
        addressManagerEmails: 'bekannt@example.com',
      }),
    ]);

    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
      { id: 'e-1', name: 'conveniat27 Basel' },
      { id: 'e-2', name: 'conveniat27 Basel Leitende' },
    ]);
    mockHitobitoService.fetchAddressManagers.mockRejectedValue(new Error('status 500'));

    const result = await populateSubeventsUseCase(
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    // A failed lookup says nothing about who the managers are — emptying the list would
    // silently stop the reminders for this Hof.
    expect(result.allEvents.map((event) => event.addressManagerEmails)).toEqual([
      'bekannt@example.com',
      'bekannt@example.com',
    ]);
    const [writes] = mockSettingsRepo.upsertHoefe.mock.calls[0] ?? [];
    expect(writes?.[0]).not.toHaveProperty('addressManagerEmails');
    expect(writes?.[0]).not.toHaveProperty('addressManagers');

    // The one line a human has to be able to find: which group was skipped, and why.
    const [warning, attributes] = mockLogger.warn.mock.calls[0] ?? [];
    expect(warning).toBe('Giving up on a Cevi.DB lookup');
    expect(attributes).toMatchObject({
      'billing.lookup': 'address managers',
      'billing.group_id': '1',
    });
    expect(attributes?.['error']).toBeInstanceOf(Error);
  });

  it('records how far the walk got after every batch', async () => {
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1', '2', '3', '4'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([]);

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    // A run cut off mid-walk — by the browser, or by the replica being replaced — leaves
    // these behind, which is how far it got. Without them it looks like it never started.
    const walked = mockLogger.debug.mock.calls.filter(
      ([message]) => message === 'Walked a batch of subgroups',
    );
    expect(walked.map(([, attributes]) => attributes?.['billing.processed_groups'])).toEqual([
      3, 4,
    ]);
    expect(walked.every(([, attributes]) => attributes?.['billing.total_groups'] === 4)).toBe(true);
  });

  it('still reports a total of zero subgroups without dividing by zero downstream', async () => {
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups());

    const progress: PopulateSubeventsProgress[] = [];
    const result = await populateSubeventsUseCase(
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
      (update) => {
        progress.push(update);
      },
    );

    expect(progress).toEqual([{ processedGroups: 0, totalGroups: 0, foundEvents: [] }]);
    expect(result.count).toBe(0);
  });

  it('renames a known Hof when its event is renamed in Cevi.DB', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        name: 'Wil',
        events: [{ eventId: 'e-1', eventName: 'Hauptlager conveniat27 - Wil' }],
        reminderRecipientsOverride: 'chef@example.com',
      }),
    ]);
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
      { id: 'e-1', name: 'Hauptlager conveniat27 - Wil + Wängi' },
    ]);

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    const [writes] = mockSettingsRepo.upsertHoefe.mock.calls[0] ?? [];
    expect(writes?.map(({ groupId, name }) => ({ groupId, name }))).toEqual([
      { groupId: '1', name: 'Wil + Wängi' },
    ]);
  });

  it('removes the Höfe whose group left the parent group, and warns about those it keeps', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        name: 'Wil',
        events: [{ eventId: 'e-1', eventName: 'conveniat27 Wil' }],
      }),
      storedHof({
        groupId: '2',
        name: 'Wängi',
        events: [{ eventId: 'e-2', eventName: 'conveniat27 Wängi' }],
      }),
      storedHof({
        groupId: '3',
        name: 'Teufen',
        events: [{ eventId: 'e-3', eventName: 'conveniat27 Teufen' }],
      }),
    ]);
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
      { id: 'e-1', name: 'conveniat27 Wil' },
    ]);
    mockSettingsRepo.deleteUnreferencedHoefe.mockResolvedValue([
      { groupId: '2', name: 'Wängi', deleted: true, references: [] },
      { groupId: '3', name: 'Teufen', deleted: false, references: ['1 form submissions'] },
    ]);

    const result = await populateSubeventsUseCase(
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    expect(mockSettingsRepo.deleteUnreferencedHoefe).toHaveBeenCalledWith(['2', '3']);
    // the deleted Hof's events are gone from the list the button shows, the kept one's stay
    expect(result.allEvents.map(({ groupId }) => groupId)).toEqual(['3', '1']);
    expect(mockLogger.warn).toHaveBeenCalledWith(
      'Keeping a Hof whose group left Cevi.DB, because it is still referenced',
      { 'billing.group_id': '3', 'hof.name': 'Teufen', 'hof.references': '1 form submissions' },
    );
  });

  it('removes no Hof when Cevi.DB lists no subgroup at all', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([storedHof({ groupId: '1', name: 'Wil' })]);
    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups());

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    expect(mockSettingsRepo.deleteUnreferencedHoefe).toHaveBeenCalledWith([]);
  });

  it('adds missing Höfe to the table of regions, and warns about those without one', async () => {
    mockHitobitoService.fetchSubgroups.mockResolvedValue([
      { id: '1', name: 'AGSOLUZG/Ostschweiz - Horw + Herisau' },
      { id: '2', name: 'Hof ohne Region' },
      // its name leaves out the region of its second Abteilung
      { id: '4699', name: 'Region Zürich - Pfäffikon + Windisch' },
    ]);
    mockHitobitoService.fetchEventsForGroup.mockResolvedValue([]);
    mockSettingsRepo.addMissingHofRegions.mockResolvedValue(['Hof ohne Region']);

    await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

    expect(mockSettingsRepo.addMissingHofRegions).toHaveBeenCalledWith(
      new Map([
        ['1', ['ag_so_lu_zg', 'region_ostschweiz']],
        ['2', []],
        ['4699', ['region_zuerich', 'ag_so_lu_zg']],
      ]),
    );
    expect(mockLogger.warn).toHaveBeenCalledWith(
      'Added Höfe without a region to the table of regions',
      { 'billing.hoefe_without_region': 'Hof ohne Region' },
    );
  });

  it('ignores Aufbau- and Abbaulager events and cleans them from the stored Höfe', async () => {
    mockSettingsRepo.getHoefe.mockResolvedValue([
      storedHof({
        groupId: '1',
        name: 'Hof Basel',
        events: [
          { eventId: 'e-existing-haupt', eventName: 'Hauptlager conveniat27 Basel' },
          { eventId: 'e-old-aufbau', eventName: 'Aufbaulager conveniat27 - Basel' },
          { eventId: 'e-old-abbau', eventName: 'Abbaulager conveniat27 - Basel' },
        ],
      }),
    ]);

    mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('2'));
    mockHitobitoService.fetchEventsForGroup.mockImplementation((groupId: string) =>
      Promise.resolve(
        groupId === '2'
          ? [
              { id: 'e-new-haupt', name: 'Hauptlager conveniat27 Bern' },
              { id: 'e-new-aufbau', name: 'Aufbaulager conveniat27 - Bern' },
              { id: 'e-new-abbau', name: 'Abbaulager conveniat27 - Bern' },
            ]
          : [],
      ),
    );

    const result = await populateSubeventsUseCase(
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    expect(result.count).toBe(1);
    expect(result.newEvents).toEqual([
      {
        eventId: 'e-new-haupt',
        eventName: 'Hauptlager conveniat27 Bern',
        groupId: '2',
        addressManagerEmails: '',
      },
    ]);
    expect(result.allEvents).toEqual([
      { eventId: 'e-existing-haupt', eventName: 'Hauptlager conveniat27 Basel', groupId: '1' },
      { eventId: 'e-new-haupt', eventName: 'Hauptlager conveniat27 Bern', groupId: '2' },
    ]);
    expect(mockSettingsRepo.upsertHoefe).toHaveBeenCalledWith([
      {
        groupId: '1',
        name: 'Hof Basel',
        events: [{ eventId: 'e-existing-haupt', eventName: 'Hauptlager conveniat27 Basel' }],
      },
      {
        groupId: '2',
        name: 'Bern',
        events: [{ eventId: 'e-new-haupt', eventName: 'Hauptlager conveniat27 Bern' }],
        addressManagerEmails: '',
        addressManagers: [],
      },
    ]);
  });

  describe('a dashboard-only Hof', () => {
    const familienlager = [{ groupId: '9', name: 'Familienlager' }];

    it('creates it with its Adressverwalter and without its events', async () => {
      mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
      mockHitobitoService.fetchEventsForGroup.mockResolvedValue([]);
      mockHitobitoService.fetchAddressManagers.mockResolvedValue([manager('fl@example.com')]);

      const result = await populateSubeventsUseCase(
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
        undefined,
        familienlager,
      );

      expect(mockSettingsRepo.upsertHoefe).toHaveBeenCalledWith([
        {
          groupId: '9',
          name: 'Familienlager',
          events: [],
          addressManagerEmails: 'fl@example.com',
          addressManagers: [manager('fl@example.com')],
        },
      ]);
      // its events are never walked, so the billing never sees its participants
      expect(mockHitobitoService.fetchEventsForGroup).not.toHaveBeenCalledWith('9');
      expect(result.allEvents).toEqual([]);
    });

    it('keeps it although it is no subgroup, and drops events found for its group', async () => {
      mockSettingsRepo.getHoefe.mockResolvedValue([
        storedHof({
          groupId: '9',
          name: 'Familienlager',
          events: [{ eventId: 'e-9', eventName: 'Familienlager conveniat27' }],
          addressManagerEmails: 'fl@example.com',
          addressManagers: [manager('fl@example.com')],
        }),
      ]);
      // moved under "Höfe" in Cevi.DB, the group's events still stay off the Hof
      mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('9'));
      mockHitobitoService.fetchEventsForGroup.mockResolvedValue([
        { id: 'e-9', name: 'Familienlager conveniat27' },
      ]);
      mockHitobitoService.fetchAddressManagers.mockRejectedValue(new Error('status 500'));

      const result = await populateSubeventsUseCase(
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
        undefined,
        familienlager,
      );

      expect(mockSettingsRepo.deleteUnreferencedHoefe).toHaveBeenCalledWith([]);
      // a failed lookup keeps the stored Adressverwalter, who open the dashboard
      expect(mockSettingsRepo.upsertHoefe).toHaveBeenCalledWith([
        { groupId: '9', name: 'Familienlager', events: [] },
      ]);
      expect(result.allEvents).toEqual([]);
    });

    it('is removed like any other Hof once it is no longer listed', async () => {
      mockSettingsRepo.getHoefe.mockResolvedValue([
        storedHof({ groupId: '1', name: 'Wil' }),
        storedHof({ groupId: '9', name: 'Familienlager' }),
      ]);
      mockHitobitoService.fetchSubgroups.mockResolvedValue(groups('1'));
      mockHitobitoService.fetchEventsForGroup.mockResolvedValue([]);

      await populateSubeventsUseCase(mockHitobitoService, mockSettingsRepo, mockLogger);

      expect(mockSettingsRepo.deleteUnreferencedHoefe).toHaveBeenCalledWith(['9']);
    });
  });
});
