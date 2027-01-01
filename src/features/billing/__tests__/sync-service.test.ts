/* eslint-disable @typescript-eslint/unbound-method */
jest.mock('@/lib/hitobito', () => ({
  HITOBITO_CONFIG: { baseUrl: 'http://mock', apiToken: 'mock' },
}));
jest.mock('@/features/billing/adapters/hitobito-service.adapter', () => ({}));
jest.mock('@/features/billing/adapters/payload-participant-repository.adapter', () => ({}));
jest.mock('@/features/billing/adapters/payload-settings.adapter', () => ({}));
jest.mock('@/features/billing/adapters/s3-storage.adapter', () => ({}));

import type {
  HitobitoServicePort,
  SyncedExternalParticipant,
} from '@/features/billing/ports/hitobito-service.port';
import type { ParticipantRepositoryPort } from '@/features/billing/ports/participant-repository.port';
import type { SettingsPort } from '@/features/billing/ports/settings.port';
import { isBillable } from '@/features/billing/services/billing-status';
import type {
  JobProgressReporter,
  JobProgressUpdate,
} from '@/features/billing/services/job-progress-reporter';
import type { SyncHistoryEntry } from '@/features/billing/services/sync-history-summary';
import {
  syncParticipantsUseCase,
  syncSingleParticipantUseCase,
} from '@/features/billing/services/sync-service';
import type { BillParticipant } from '@/features/payload-cms/payload-types';

/**
 * A reporter that records what the use case published, so a test can assert on the frames
 * an operator would have seen.
 */
const collectingReporter = (
  shouldCancel: () => boolean,
): { reporter: JobProgressReporter; updates: JobProgressUpdate[] } => {
  const updates: JobProgressUpdate[] = [];
  return {
    updates,
    reporter: {
      report: async (update): Promise<void> => {
        updates.push(update);
        await Promise.resolve();
      },
      shouldCancel: async (): Promise<boolean> => {
        await Promise.resolve();
        return shouldCancel();
      },
      finish: async (): Promise<void> => {
        await Promise.resolve();
      },
    },
  };
};

/** A synced participation whose Cevi.DB record differs from what is on file. */
const externalParticipant = (
  overrides: Partial<SyncedExternalParticipant> = {},
): SyncedExternalParticipant => ({
  participationId: 'part-1',
  participantId: 'user-1',
  eventId: 'event-1',
  firstName: 'Max',
  lastName: 'Mustermann',
  nickname: 'Muster',
  fullName: 'Max Mustermann',
  roleTypes: ['Event::Role::Participant'],
  enrollmentDate: '2026-06-22T00:00:00Z',
  street: 'Musterstrasse',
  housenumber: '42',
  zip: '8000',
  zipCode: '8000',
  town: 'Zürich',
  country: 'CH',
  gender: 'male',
  birthday: '1990-01-01',
  active: true,
  ...overrides,
});

/** A registration that passes validation, so the tests below isolate the billing rule. */
const completeAnswers = {
  'AHV-Nummer?': '756.1234.5678.90',
  'T-Shirt Grösse (unisex)': 'L',
  'Mailadresse für Rechnung': 'max@example.com',
  'Name der Krankenkasse': 'Assura',
  'Versichertennummer (Nummer auf der Krankenkassenkarte)': '123456789',
  'Notfallkontakt Vollständiger Name': 'Erika Mustermann',
  'Notfallkontakt Telefonnummer': '079 123 45 67',
  Essgewohnheit: 'vegetarisch',
  'Administrationsangaben Anmeldestatus': 'erfasst durch AVP',
};

const billedRow = (overrides: Record<string, unknown> = {}): BillParticipant =>
  ({
    id: 'doc-1',
    participationUuid: 'part-1',
    userId: 'user-1',
    eventId: 'event-1',
    groupId: 'group-1',
    eventName: 'Test Event',
    status: 'bill_sent',
    roleType: 'Event::Role::Participant',
    firstName: 'Max',
    lastName: 'Mustermann',
    nickname: 'Muster',
    fullName: 'Max Mustermann',
    street: 'Musterstrasse',
    zip: '8000',
    zipCode: '8000',
    town: 'Zürich',
    gender: 'male',
    birthday: '1990-01-01',
    email: 'max@example.com',
    anmeldestatus: 'erfasst durch AVP',
    missingStammdaten: [],
    missingAnmeldeangaben: [],
    active: true,
    // The row carries a raised bill.
    invoiceNumber: '2027-0001',
    billCreatedDate: '2027-01-05T10:00:00Z',
    syncHistory: [],
    ...overrides,
  }) as unknown as BillParticipant;

/** A row that waits for its bill. */
const waitingRow = (overrides: Record<string, unknown> = {}): BillParticipant =>
  billedRow({ status: 'new', invoiceNumber: null, billCreatedDate: null, ...overrides });

/** A row whose person has no house number in the Cevi.DB, which is a Pflichtangabe. */
const rowWithoutNumber = (overrides: Record<string, unknown> = {}): BillParticipant =>
  waitingRow({
    status: 'pflichtangaben_missing',
    missingStammdaten: ['Hausnummer'],
    ...overrides,
  });

/** The history a sync wrote, which Payload types as any JSON. */
const historyOf = (update: Partial<BillParticipant> | undefined): SyncHistoryEntry[] =>
  (update?.syncHistory ?? []) as SyncHistoryEntry[];

/** What the sync wrote to one row, if it wrote to it at all. */
const updateOf = (
  update: jest.Mocked<ParticipantRepositoryPort>['update'],
  id: string,
): Partial<BillParticipant> | undefined =>
  update.mock.calls.find(([documentId]) => documentId === id)?.[1];

describe('Sync Service', () => {
  let mockParticipantRepo: jest.Mocked<ParticipantRepositoryPort>;
  let mockHitobitoService: jest.Mocked<HitobitoServicePort>;
  let mockSettingsRepo: jest.Mocked<SettingsPort>;
  const mockLogger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  const mockEvent = {
    eventId: 'event-1',
    eventName: 'Test Event',
    groupId: 'group-1',
  };

  beforeEach(() => {
    mockParticipantRepo = {
      findById: jest.fn(),
      findByParticipationUuid: jest.fn(),
      findRemovedParticipant: jest.fn(),
      findActiveForEvent: jest.fn().mockResolvedValue([]),
      findForRegenerateAll: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findPdfFilenameById: jest.fn(),
      findPendingBilling: jest.fn(),
      uploadPdf: jest.fn(),
    };

    mockHitobitoService = {
      fetchParticipations: jest.fn(),
      fetchListedParticipationIds: jest.fn().mockResolvedValue(new Set()),
      fetchParticipationAnswers: jest.fn(),
      fetchSubgroups: jest.fn(),
      fetchEventsForGroup: jest.fn(),
      fetchAddressManagers: jest.fn(),
      updateParticipationAnswer: jest
        .fn()
        .mockResolvedValue({ changed: true, previous: 'erfasst durch AVP' }),
      markParticipationPaid: jest
        .fn()
        .mockResolvedValue({ changed: true, previous: 'Rechnung gestellt' }),
    };

    mockSettingsRepo = {
      getBillSettings: jest.fn().mockResolvedValue({
        // A role is only billable if something prices it, so the fixture has to price the
        // roles its participations use.
        rolePricing: [
          { roleTypePattern: 'Event::Role::Participant', label: 'Teilnehmendenbeitrag', amount: 1 },
          { roleTypePattern: 'Event::Role::Leader', label: 'Leitendenbeitrag', amount: 1 },
          {
            roleTypePattern: 'Event::Role::AssistantLeader',
            label: 'Leitendenbeitrag',
            amount: 1,
          },
        ],
      }),
      getRegistrationManagement: jest.fn(),
      getHoefe: jest.fn(),
      getHofEvents: jest.fn().mockResolvedValue([mockEvent]),
      upsertHoefe: jest.fn(),
      deleteUnreferencedHoefe: jest.fn(),
      addMissingHofRegions: jest.fn(),
      updateNextReferenceNumber: jest.fn(),
    };

    jest.clearAllMocks();
  });

  it('should update status from pflichtangaben_missing to new when all pflichtangaben are present now', async () => {
    // 1. Existing participant in DB has missing mandatory fields
    const mockExisting = {
      id: 'doc-1',
      participationUuid: 'part-1',
      userId: 'user-1',
      eventId: 'event-1',
      status: 'pflichtangaben_missing',
      roleType: 'Event::Role::Participant',
      active: true,
      syncHistory: [],
    };
    mockParticipantRepo.findByParticipationUuid.mockResolvedValue(
      mockExisting as unknown as BillParticipant,
    );

    // 2. Hitobito service returns the participation
    const mockExternalParticipant: SyncedExternalParticipant = {
      participationId: 'part-1',
      participantId: 'user-1',
      eventId: 'event-1',
      firstName: 'Max',
      lastName: 'Mustermann',
      nickname: 'Muster',
      fullName: 'Max Mustermann',
      roleTypes: ['Event::Role::Participant'],
      enrollmentDate: '2026-06-22T00:00:00Z',
      street: 'Musterstrasse',
      housenumber: '42',
      zipCode: '8000',
      town: 'Zürich',
      country: 'CH',
      gender: 'male',
      birthday: '1990-01-01',
      active: true,
    };
    mockHitobitoService.fetchParticipations.mockResolvedValue([mockExternalParticipant]);

    // Answers are now complete
    const mockAnswers = {
      'AHV-Nummer?': '756.1234.5678.90',
      'T-Shirt Grösse (unisex)': 'L',
      'Mailadresse für Rechnung': 'max@example.com',
      'Name der Krankenkasse': 'Assura',
      'Versichertennummer (Nummer auf der Krankenkassenkarte)': '123456789',
      'Notfallkontakt Vollständiger Name': 'Erika Mustermann',
      'Notfallkontakt Telefonnummer': '079 123 45 67',
      Essgewohnheit: 'vegetarisch',
      'Administrationsangaben Anmeldestatus': 'erfasst durch AVP',
    };
    mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(mockAnswers);

    const summary = await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    expect(summary.errors).toHaveLength(0);
    expect(summary.changedCount).toBe(1);

    // Should update repo with status 'new' (fully captured)
    expect(mockParticipantRepo.update).toHaveBeenCalledWith(
      'doc-1',
      expect.objectContaining({
        status: 'new',
        missingStammdaten: [],
        missingAnmeldeangaben: [],
      }),
    );
  });

  it('should transition to pflichtangaben_missing if mandatory fields are missing', async () => {
    // 1. Existing participant in DB is currently marked as new/OK
    const mockExisting = {
      id: 'doc-1',
      participationUuid: 'part-1',
      userId: 'user-1',
      eventId: 'event-1',
      status: 'new',
      roleType: 'Event::Role::Participant',
      active: true,
      syncHistory: [],
    };
    mockParticipantRepo.findByParticipationUuid.mockResolvedValue(
      mockExisting as unknown as BillParticipant,
    );

    // 2. Hitobito service returns the participation
    const mockExternalParticipant: SyncedExternalParticipant = {
      participationId: 'part-1',
      participantId: 'user-1',
      eventId: 'event-1',
      firstName: 'Max',
      lastName: 'Mustermann',
      nickname: 'Muster',
      fullName: 'Max Mustermann',
      roleTypes: ['Event::Role::Participant'],
      enrollmentDate: '2026-06-22T00:00:00Z',
      street: 'Musterstrasse',
      housenumber: '42',
      zipCode: '8000',
      town: 'Zürich',
      country: 'CH',
      gender: 'male',
      birthday: '1990-01-01',
      active: true,
    };
    mockHitobitoService.fetchParticipations.mockResolvedValue([mockExternalParticipant]);

    // Answers are missing AHV
    const mockAnswers = {
      'T-Shirt Grösse (unisex)': 'L',
      'Mailadresse für Rechnung': 'max@example.com',
      'Name der Krankenkasse': 'Assura',
      'Versichertennummer (Nummer auf der Krankenkassenkarte)': '123456789',
      'Notfallkontakt Vollständiger Name': 'Erika Mustermann',
      'Notfallkontakt Telefonnummer': '079 123 45 67',
      Essgewohnheit: 'vegetarisch',
      'Administrationsangaben Anmeldestatus': 'erfasst durch AVP',
    };
    mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(mockAnswers);

    const summary = await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    expect(summary.errors).toHaveLength(0);
    expect(summary.changedCount).toBe(1);

    // Should update repo with status 'pflichtangaben_missing'
    expect(mockParticipantRepo.update).toHaveBeenCalledWith(
      'doc-1',
      expect.objectContaining({
        status: 'pflichtangaben_missing',
        missingStammdaten: [],
        missingAnmeldeangaben: ['AHV-Nummer'],
      }),
    );
  });

  it('blocks billing when the Anmeldestatus answer is missing', async () => {
    // The Hof confirms a registration via "Administrationsangaben » Anmeldestatus". Without
    // it we do not know what we would be invoicing, so the row is not billable.
    const withoutAnmeldestatus = Object.fromEntries(
      Object.entries(completeAnswers).filter(([question]) => !question.includes('Anmeldestatus')),
    );

    mockParticipantRepo.findByParticipationUuid.mockResolvedValue({
      id: 'doc-1',
      participationUuid: 'part-1',
      userId: 'user-1',
      eventId: 'event-1',
      status: 'new',
      roleType: 'Event::Role::Participant',
      active: true,
      syncHistory: [],
    } as unknown as BillParticipant);
    mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
    mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(withoutAnmeldestatus);

    await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
    expect(update?.status).toBe('pflichtangaben_missing');
    expect(update?.missingAnmeldeangaben).toEqual(['Anmeldestatus']);
    expect(isBillable(String(update?.status))).toBe(false);
  });

  it('files a new participant entered as Teilnehmer:in and Hauptleitung under the Hauptleitung', async () => {
    mockParticipantRepo.findByParticipationUuid.mockResolvedValue(null);
    mockParticipantRepo.findRemovedParticipant.mockResolvedValue(null);
    mockHitobitoService.fetchParticipations.mockResolvedValue([
      externalParticipant({ roleTypes: ['Event::Role::Participant', 'Event::Role::Leader'] }),
    ]);
    mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

    await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    const [created] = mockParticipantRepo.create.mock.calls[0] ?? [];
    expect(created).toMatchObject({ roleType: 'Event::Role::Leader', status: 'new' });
  });

  it('ignores Aufbau- and Abbaulager events configured in settings and deactivates active participants', async () => {
    mockSettingsRepo.getHofEvents.mockResolvedValue([
      { eventId: 'haupt-1', eventName: 'Hauptlager conveniat27 - Test', groupId: '1' },
      { eventId: 'aufbau-1', eventName: 'Aufbaulager conveniat27 - Test', groupId: '1' },
      { eventId: 'abbau-1', eventName: 'Abbaulager conveniat27 - Test', groupId: '1' },
    ]);
    mockSettingsRepo.getBillSettings.mockResolvedValue({
      rolePricing: [],
    } as unknown as Awaited<ReturnType<typeof mockSettingsRepo.getBillSettings>>);

    const unbilledAufbauParticipant = {
      id: 'part-aufbau-1',
      status: 'new',
      eventId: 'aufbau-1',
      participationUuid: 'uuid-1',
    };
    const billedAbbauParticipant = {
      id: 'part-abbau-1',
      status: 'bill_sent',
      invoiceNumber: '2027-0042',
      eventId: 'abbau-1',
      participationUuid: 'uuid-2',
    };

    mockParticipantRepo.findActiveForEvent.mockImplementation((eventId: string) => {
      if (eventId === 'aufbau-1') return Promise.resolve([unbilledAufbauParticipant as never]);
      if (eventId === 'abbau-1') return Promise.resolve([billedAbbauParticipant as never]);
      return Promise.resolve([]);
    });

    mockHitobitoService.fetchParticipations.mockResolvedValue([]);

    const summary = await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    // Only Hauptlager event should be queried, Aufbau and Abbau must be skipped
    expect(mockHitobitoService.fetchParticipations).toHaveBeenCalledTimes(1);
    expect(mockHitobitoService.fetchParticipations).toHaveBeenCalledWith('1', 'haupt-1');
    expect(summary.errors).toHaveLength(0);

    const [call1, call2] = mockParticipantRepo.update.mock.calls;
    expect(call1?.[0]).toBe('part-aufbau-1');
    expect(call1?.[1]?.status).toBe('removed');
    const aufbauHistory = call1?.[1]?.syncHistory as { action: string; reviewReason?: string }[];
    expect(aufbauHistory.at(-1)?.action).toBe('removed_detected');
    expect(aufbauHistory.at(-1)?.reviewReason).toContain('ausgeschlossen');

    expect(call2?.[0]).toBe('part-abbau-1');
    expect(call2?.[1]?.status).toBe('needs_manual_review');
    const abbauHistory = call2?.[1]?.syncHistory as { action: string; reviewReason?: string }[];
    expect(abbauHistory.at(-1)?.action).toBe('manual_review_required');
    expect(abbauHistory.at(-1)?.reviewReason).toContain('ausgeschlossen');

    expect(summary.removedCount).toBe(1);
    expect(summary.needsReviewCount).toBe(1);
  });

  it('leaves a paid bill on an Aufbau- or Abbaulager alone instead of failing the run', async () => {
    // A paid row cannot be parked for review; the hook would refuse it and end the sync.
    mockSettingsRepo.getHofEvents.mockResolvedValue([
      { eventId: 'abbau-1', eventName: 'Abbaulager conveniat27 - Test', groupId: '1' },
    ]);
    mockParticipantRepo.findActiveForEvent.mockResolvedValue([
      { id: 'part-abbau-1', status: 'paid', invoiceNumber: '2027-0042', eventId: 'abbau-1' },
    ] as never);

    const summary = await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    expect(mockParticipantRepo.update).not.toHaveBeenCalled();
    expect(summary.needsReviewCount).toBe(0);
  });

  it('safely handles malformed settings rows with missing or non-string eventName without throwing', async () => {
    mockSettingsRepo.getHofEvents.mockResolvedValue([
      { eventId: 'h-1', eventName: 'Hauptlager conveniat27 - Test', groupId: '1' },
      { eventId: 'malformed-1', eventName: undefined as unknown as string, groupId: '1' },
      { eventId: 'malformed-2', eventName: null as unknown as string, groupId: '1' },
    ]);
    mockSettingsRepo.getBillSettings.mockResolvedValue({
      rolePricing: [],
    } as unknown as Awaited<ReturnType<typeof mockSettingsRepo.getBillSettings>>);

    mockHitobitoService.fetchParticipations.mockResolvedValue([]);

    const summary = await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    expect(mockHitobitoService.fetchParticipations).toHaveBeenCalledTimes(3);
    expect(summary.errors).toHaveLength(0);
  });

  describe('progress reporting', () => {
    const threeEvents = [
      { eventId: 'event-1', eventName: 'Lager Bern', groupId: 'group-1' },
      { eventId: 'event-2', eventName: 'Lager Chur', groupId: 'group-2' },
      { eventId: 'event-3', eventName: 'Lager Sitten', groupId: 'group-3' },
    ];

    beforeEach(() => {
      mockSettingsRepo.getHofEvents.mockResolvedValue(threeEvents);
      mockSettingsRepo.getBillSettings.mockResolvedValue(
        {} as unknown as Awaited<ReturnType<typeof mockSettingsRepo.getBillSettings>>,
      );
      mockHitobitoService.fetchParticipations.mockResolvedValue([]);
    });

    it('names the event it is about to walk, and closes on the full count', async () => {
      const { reporter, updates } = collectingReporter(() => false);

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
        reporter,
      );

      expect(summary.cancelled).toBeUndefined();
      expect(updates.map((update) => update.processedItems)).toEqual([0, 1, 2, 3]);
      expect(updates.map((update) => update.currentItemName)).toEqual([
        'Lager Bern',
        'Lager Chur',
        'Lager Sitten',
        '',
      ]);
      expect(updates.every((update) => update.totalItems === 3)).toBe(true);
    });

    it('stops at the next event boundary when a cancellation is requested', async () => {
      // Cancel is requested while the first event is being walked.
      let cancelled = false;
      const { reporter, updates } = collectingReporter(() => cancelled);
      mockHitobitoService.fetchParticipations.mockImplementation(async () => {
        cancelled = true;
        await Promise.resolve();
        return [];
      });

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
        reporter,
      );

      expect(summary.cancelled).toBe(true);
      // Event one ran to completion; event two was never fetched.
      expect(mockHitobitoService.fetchParticipations).toHaveBeenCalledTimes(1);
      // No closing full-count frame — the bar must not jump to 100% on a cancelled run.
      expect(updates.at(-1)?.processedItems).toBe(1);
    });

    it('runs unchanged when no reporter is supplied', async () => {
      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(summary.cancelled).toBeUndefined();
      expect(mockHitobitoService.fetchParticipations).toHaveBeenCalledTimes(3);
    });
  });

  it('points the operator at the Höfe when no event is configured', async () => {
    mockSettingsRepo.getHofEvents.mockResolvedValue([]);
    mockSettingsRepo.getBillSettings.mockResolvedValue(
      {} as unknown as Awaited<ReturnType<typeof mockSettingsRepo.getBillSettings>>,
    );

    const summary = await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

    // Without configured events the run cannot start, and the Höfe list that fixes it has
    // to reach the admin UI as a link rather than as prose.
    expect(summary.errors).toEqual(['No events configured on any Hof.']);
    expect(summary.relatedDocuments).toEqual(['hoefe']);
  });

  describe('a participation that has already been billed', () => {
    it('parks a billed participant for review instead of queueing a second bill', async () => {
      // The role stops being priced — the settings row was renamed. Before, this wrote
      // `invalid_anmeldeangaben`, and the next sync after the row came back wrote `new`,
      // which is what earned the participant a second invoice.
      mockSettingsRepo.getHofEvents.mockResolvedValue([mockEvent]);
      mockSettingsRepo.getBillSettings.mockResolvedValue({
        rolePricing: [{ roleTypePattern: 'Event::Role::Leader', label: 'Leitend', amount: 1 }],
      } as unknown as Awaited<ReturnType<typeof mockSettingsRepo.getBillSettings>>);
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(billedRow());
      mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

      await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      expect(update?.status).toBe('needs_manual_review');
      // Whatever else changed, the row must not be billable again.
      expect(isBillable(String(update?.status))).toBe(false);
    });

    it('records why it needs a human, in the sync history', async () => {
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(billedRow());
      mockHitobitoService.fetchParticipations.mockResolvedValue([
        externalParticipant({ birthday: '2012-05-01' }),
      ]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

      await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      expect(update?.status).toBe('needs_manual_review');
      const history = update?.syncHistory as { action: string; reviewReason?: string }[];
      expect(history.at(-1)?.action).toBe('manual_review_required');
      expect(history.at(-1)?.reviewReason).toContain('Geburtsdatum');
    });

    it('takes a new address on a billed participant without parking the bill', async () => {
      // The bill is still what they owe. The move is recorded, but nobody has to look at it.
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(
        billedRow({ anmeldestatus: 'Rechnung gestellt' }),
      );
      mockHitobitoService.fetchParticipations.mockResolvedValue([
        externalParticipant({ street: 'Talstrasse', town: 'Bern' }),
      ]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue({
        ...completeAnswers,
        'Administrationsangaben Anmeldestatus': 'Rechnung gestellt',
      });

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      expect(update?.status).toBe('bill_sent');
      expect(update?.street).toBe('Talstrasse');
      const history = update?.syncHistory as {
        action: string;
        diff?: Record<string, unknown>;
        reviewReason?: string;
      }[];
      expect(history.at(-1)?.action).toBe('participant_updated');
      expect(history.at(-1)?.diff).toHaveProperty('street');
      expect(history.at(-1)?.reviewReason).toBeUndefined();
      expect(summary.needsReviewCount).toBe(0);
    });

    it('counts the parked participations so the toolbar can report them', async () => {
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(billedRow());
      mockHitobitoService.fetchParticipations.mockResolvedValue([
        externalParticipant({ birthday: '2012-05-01' }),
      ]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(summary.needsReviewCount).toBe(1);
    });

    it('retries the Anmeldestatus write-back when the Cevi.DB never took it', async () => {
      // The bill is out, but the Cevi.DB still says "erfasst durch AVP" — the write-back
      // at send time failed. The sync is the only thing that comes back to it.
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(billedRow());
      mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(mockHitobitoService.updateParticipationAnswer).toHaveBeenCalledWith(
        'group-1',
        'event-1',
        'part-1',
        ['anmeldestatus'],
        'Rechnung gestellt',
        ['definitiv'],
      );

      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      expect(update?.anmeldestatus).toBe('Rechnung gestellt');
      // The value this run wrote itself must not park the row for a human.
      expect(update?.status).toBe('bill_sent');
      const history = update?.syncHistory as { action: string; value?: string }[];
      expect(history[0]).toEqual(
        expect.objectContaining({
          action: 'anmeldestatus_written_to_cevidb',
          value: 'Rechnung gestellt',
        }),
      );
      expect(summary.errors).toHaveLength(0);
    });

    it('does not report the value it just wrote as an incoming change', async () => {
      // The row already reads "Rechnung gestellt"; the Cevi.DB lost it. Writing it back
      // and then recording "Rechnung gestellt → erfasst durch AVP" would be a diff of our
      // own making.
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(
        billedRow({ anmeldestatus: 'Rechnung gestellt' }),
      );
      mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

      await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      const history = update?.syncHistory as { action: string; diff?: Record<string, unknown> }[];
      expect(history.at(-1)?.diff?.['anmeldestatus']).toBeUndefined();
      expect(update?.anmeldestatus).toBe('Rechnung gestellt');
    });

    it('keeps the row and names the person when the retry fails', async () => {
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(billedRow());
      mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);
      mockHitobitoService.updateParticipationAnswer.mockRejectedValue(new Error('Status 500'));

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      expect(update?.anmeldestatus).toBe('erfasst durch AVP');
      const history = update?.syncHistory as { action: string; reviewReason?: string }[];
      expect(history[0]?.action).toBe('anmeldestatus_writeback_failed');
      expect(summary.errors[0]).toContain('Max Mustermann');
      // A failed write-back is not a reason to stop syncing the event.
      expect(summary.errors).toHaveLength(1);
    });

    it('retries the payment write-back for a paid bill the Cevi.DB does not show as paid', async () => {
      // The import booked the payment, but its write-back never landed: the Cevi.DB still
      // reads "Rechnung gestellt".
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(
        billedRow({ status: 'paid', anmeldestatus: 'Rechnung gestellt' }),
      );
      mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue({
        ...completeAnswers,
        'Administrationsangaben Anmeldestatus': 'Rechnung gestellt',
      });

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(mockHitobitoService.markParticipationPaid).toHaveBeenCalledWith(
        'group-1',
        'event-1',
        'part-1',
        ['anmeldestatus'],
        'definitiv',
      );
      expect(mockHitobitoService.updateParticipationAnswer).not.toHaveBeenCalled();
      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      expect(update?.anmeldestatus).toBe('definitiv');
      expect(update?.status).toBe('paid');
      expect(summary.errors).toHaveLength(0);
    });

    it('retries the payment write-back when the AVP had already set definitiv', async () => {
      // "definitiv" came from the AVP, not from the import, whose write-back failed: the
      // "bezahlt" box is still empty.
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(
        billedRow({
          status: 'paid',
          anmeldestatus: 'definitiv',
          syncHistory: [
            { date: '2027-02-01T00:00:00Z', action: 'payment_booked' },
            { date: '2027-02-01T00:00:05Z', action: 'payment_writeback_failed' },
          ],
        }),
      );
      mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue({
        ...completeAnswers,
        'Administrationsangaben Anmeldestatus': 'definitiv',
      });

      await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(mockHitobitoService.markParticipationPaid).toHaveBeenCalledTimes(1);
      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      const history = update?.syncHistory as unknown as { action: string }[];
      expect(history.map((entry) => entry.action)).toContain('payment_written_to_cevidb');
    });

    it('keeps a paid bill paid when the registration changes afterwards', async () => {
      // The money is in; a change in the Cevi.DB is a refund question, and parking the row
      // for review would hide that it is paid.
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(
        billedRow({
          status: 'paid',
          anmeldestatus: 'definitiv',
          syncHistory: [
            { date: '2027-02-01T00:00:00Z', action: 'payment_booked' },
            { date: '2027-02-01T00:00:05Z', action: 'payment_written_to_cevidb' },
          ],
        }),
      );
      mockHitobitoService.fetchParticipations.mockResolvedValue([
        externalParticipant({ town: 'Bern' }),
      ]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue({
        ...completeAnswers,
        'Administrationsangaben Anmeldestatus': 'definitiv',
      });

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      expect(update?.status).toBe('paid');
      expect(update?.town).toBe('Bern');
      expect(mockHitobitoService.markParticipationPaid).not.toHaveBeenCalled();
      expect(summary.needsReviewCount).toBe(0);
    });

    it('leaves a billed participant alone when nothing about them changed', async () => {
      // A settled row: the bill is out and the Cevi.DB already says so, so there is
      // nothing left for this sync to do or to write back.
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(
        billedRow({ anmeldestatus: 'Rechnung gestellt' }),
      );
      mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue({
        ...completeAnswers,
        'Administrationsangaben Anmeldestatus': 'Rechnung gestellt',
      });

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      const [, update] = mockParticipantRepo.update.mock.calls[0] ?? [];
      // Only the sync timestamp is touched; the status is not in the payload at all.
      expect(update?.status).toBeUndefined();
      expect(summary.needsReviewCount).toBe(0);
      expect(summary.unchangedCount).toBe(1);
    });
  });

  const syncRow = async (
    row: BillParticipant,
    external: SyncedExternalParticipant,
  ): Promise<{
    update: Partial<BillParticipant> | undefined;
    changedCount: number;
    unchangedCount: number;
  }> => {
    mockParticipantRepo.findByParticipationUuid.mockResolvedValue(row);
    mockHitobitoService.fetchParticipations.mockResolvedValue([external]);
    mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

    const summary = await syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );
    return {
      update: updateOf(mockParticipantRepo.update, 'doc-1'),
      changedCount: summary.changedCount,
      unchangedCount: summary.unchangedCount,
    };
  };

  describe('the house number', () => {
    it('is stored with a new registration, so the bill can print it', async () => {
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(null);
      mockParticipantRepo.findRemovedParticipant.mockResolvedValue(null);
      mockHitobitoService.fetchParticipations.mockResolvedValue([externalParticipant()]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

      await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(mockParticipantRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ street: 'Musterstrasse', housenumber: '42' }),
      );
    });

    it('is stored empty with a new registration that has none', async () => {
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(null);
      mockParticipantRepo.findRemovedParticipant.mockResolvedValue(null);
      const external = externalParticipant({ housenumber: null });
      mockHitobitoService.fetchParticipations.mockResolvedValue([external]);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);

      await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(mockParticipantRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          housenumber: '',
          status: 'pflichtangaben_missing',
          missingStammdaten: ['Hausnummer'],
        }),
      );
    });

    // Every row lacks it on the first sync after the field arrived. Marking them all `updated`
    // would tell an editor the Cevi.DB changed, which it did not.
    it.each([undefined, null])(
      'is filled in on a row that holds %s, without calling that a change',
      async (housenumber) => {
        const { update, changedCount, unchangedCount } = await syncRow(
          waitingRow({ housenumber }),
          externalParticipant(),
        );

        expect(update?.housenumber).toBe('42');
        expect(update?.status).toBeUndefined();
        expect(historyOf(update).map(({ action }) => action)).toEqual(['sync_confirmed']);
        expect({ changedCount, unchangedCount }).toEqual({ changedCount: 0, unchangedCount: 1 });
      },
    );

    it.each([undefined, null])(
      'is filled in as empty on a row that holds %s when the Cevi.DB has none',
      async (housenumber) => {
        const { update, changedCount, unchangedCount } = await syncRow(
          rowWithoutNumber({ housenumber }),
          externalParticipant({ housenumber: null }),
        );

        expect(update?.housenumber).toBe('');
        expect(update?.status).toBeUndefined();
        expect(historyOf(update).map(({ action }) => action)).toEqual(['sync_confirmed']);
        expect({ changedCount, unchangedCount }).toEqual({ changedCount: 0, unchangedCount: 1 });
      },
    );

    it('is recorded as a change when it is added to a row synced without one', async () => {
      const { update, changedCount } = await syncRow(
        rowWithoutNumber({ housenumber: '' }),
        externalParticipant(),
      );

      expect(update?.housenumber).toBe('42');
      expect(update?.status).toBe('new');
      expect(historyOf(update).at(-1)?.diff).toMatchObject({
        housenumber: { from: '', to: '42' },
      });
      expect(changedCount).toBe(1);
    });

    it.each([null, ''])(
      'is recorded when the Cevi.DB clears it to %p, and again when it comes back',
      async (housenumber) => {
        const row = waitingRow({ housenumber: '42' });
        const cleared = await syncRow(row, externalParticipant({ housenumber }));

        expect(cleared.update?.housenumber).toBe('');
        expect(cleared.update?.status).toBe('pflichtangaben_missing');
        expect(historyOf(cleared.update).at(-1)?.diff).toMatchObject({
          housenumber: { from: '42', to: '' },
        });

        mockParticipantRepo.update.mockClear();
        const restored = await syncRow({ ...row, ...cleared.update }, externalParticipant());

        expect(restored.update?.housenumber).toBe('42');
        expect(historyOf(restored.update).at(-1)?.diff).toMatchObject({
          housenumber: { from: '', to: '42' },
        });
      },
    );

    it('is recorded as a change once the Cevi.DB holds a different one', async () => {
      const { update } = await syncRow(
        waitingRow({ housenumber: '42' }),
        externalParticipant({ housenumber: '7' }),
      );

      expect(update?.housenumber).toBe('7');
      expect(update?.status).toBe('updated');
    });
  });

  /** Syncs an event of two billed registrations whose list comes back empty. */
  const syncEmptyList = (): ReturnType<typeof syncParticipantsUseCase> => {
    mockHitobitoService.fetchParticipations.mockResolvedValue([]);
    mockParticipantRepo.findActiveForEvent.mockResolvedValue([
      billedRow(),
      billedRow({ id: 'doc-2', participationUuid: 'part-2' }),
    ]);
    return syncParticipantsUseCase(
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );
  };

  describe('a registration the Cevi.DB no longer lists', () => {
    /** Four registrations stay, so losing one is well below the drop guard. */
    const staying = ['part-2', 'part-3', 'part-4', 'part-5'];

    const syncWithout = async (
      vanished: BillParticipant,
      listed: SyncedExternalParticipant[] = staying.map((id) =>
        externalParticipant({ participationId: id, participantId: `user-${id}` }),
      ),
    ): Promise<Awaited<ReturnType<typeof syncParticipantsUseCase>>> => {
      mockHitobitoService.fetchParticipations.mockResolvedValue(listed);
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);
      mockParticipantRepo.findByParticipationUuid.mockResolvedValue(null);
      mockParticipantRepo.findRemovedParticipant.mockResolvedValue(null);
      mockParticipantRepo.findActiveForEvent.mockResolvedValue([
        vanished,
        ...staying.map((id) =>
          billedRow({ id: `doc-${id}`, participationUuid: id, status: 'new', invoiceNumber: null }),
        ),
      ]);
      return syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );
    };

    it('cancels a bill that was already sent, and says so in the history', async () => {
      const summary = await syncWithout(
        billedRow({ status: 'bill_sent', billSentDate: '2027-01-06T10:00:00Z' }),
      );

      const removal = updateOf(mockParticipantRepo.update, 'doc-1');
      expect(removal?.status).toBe('removed');
      const history = removal?.syncHistory as unknown as {
        action: string;
        reviewReason?: string;
      }[];
      expect(history.at(-1)).toMatchObject({
        action: 'removed_detected',
        reviewReason:
          'Die Anmeldung ist in der Cevi.DB nicht mehr vorhanden. Die Rechnung 2027-0001 war ' +
          'bereits versendet und wurde deshalb storniert.',
      });
      expect(summary.removedCount).toBe(1);
    });

    it('asks for a refund when the cancelled bill was already paid', async () => {
      await syncWithout(billedRow({ status: 'paid', billSentDate: '2027-01-06T10:00:00Z' }));

      const removal = updateOf(mockParticipantRepo.update, 'doc-1');
      expect(removal?.status).toBe('removed');
      const history = removal?.syncHistory as unknown as { reviewReason?: string }[];
      expect(history.at(-1)?.reviewReason).toContain('zurückerstattet');
    });

    it('cancels a bill parked for manual review as well', async () => {
      await syncWithout(billedRow({ status: 'needs_manual_review', billSentDate: null }));

      const removal = updateOf(mockParticipantRepo.update, 'doc-1');
      expect(removal?.status).toBe('removed');
      const history = removal?.syncHistory as unknown as { reviewReason?: string }[];
      expect(history.at(-1)?.reviewReason).toContain(
        'Die Rechnung 2027-0001 wurde deshalb storniert.',
      );
    });

    it('removes nothing when one of the registrations could not be read', async () => {
      const summary = await syncWithout(billedRow({ status: 'bill_sent' }), [
        ...staying.map((id) =>
          externalParticipant({ participationId: id, participantId: `user-${id}` }),
        ),
        externalParticipant({ participationId: 'part-6', participantId: '' }),
      ]);

      expect(updateOf(mockParticipantRepo.update, 'doc-1')).toBeUndefined();
      expect(summary.removedCount).toBe(0);
      expect(summary.errors.at(-1)).toContain('Abmeldungen wurden nicht übernommen');
    });

    it('leaves a row as it was when its answers could not be read, and removes nothing', async () => {
      // `part-2` is billed and its bill is out, so an empty answers map would clear its bill
      // e-mail and write "Rechnung gestellt" back over whatever the Cevi.DB holds.
      mockHitobitoService.fetchParticipations.mockResolvedValue(
        staying.map((id) =>
          externalParticipant({ participationId: id, participantId: `user-${id}` }),
        ),
      );
      mockHitobitoService.fetchParticipationAnswers.mockImplementation((_eventId, id) =>
        id === 'part-2'
          ? Promise.reject(new Error('This operation was aborted'))
          : Promise.resolve(completeAnswers),
      );
      const rows = staying.map((id) =>
        id === 'part-2'
          ? billedRow({ id: `doc-${id}`, participationUuid: id })
          : waitingRow({ id: `doc-${id}`, participationUuid: id }),
      );
      mockParticipantRepo.findByParticipationUuid.mockImplementation((uuid) =>
        Promise.resolve(rows.find((row) => row.participationUuid === uuid) ?? null),
      );
      mockParticipantRepo.findActiveForEvent.mockResolvedValue([billedRow(), ...rows]);

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(mockParticipantRepo.update.mock.calls.map(([id]) => id)).toEqual([
        'doc-part-3',
        'doc-part-4',
        'doc-part-5',
      ]);
      expect(mockHitobitoService.updateParticipationAnswer).not.toHaveBeenCalled();
      expect(summary.removedCount).toBe(0);
      expect(summary.errors).toEqual([
        expect.stringContaining('Teilnahme part-2 konnte nicht synchronisiert werden'),
        expect.stringContaining('Abmeldungen wurden nicht übernommen'),
      ]);
    });

    describe('when the list comes back empty for a Hof too small for the drop guard', () => {
      it('cancels no bill when the API token has no access to the event', async () => {
        mockHitobitoService.fetchListedParticipationIds.mockRejectedValue(
          new Error('API GET failed: 403 Forbidden'),
        );

        const summary = await syncEmptyList();

        expect(mockParticipantRepo.update).not.toHaveBeenCalled();
        expect(summary.removedCount).toBe(0);
        expect(summary.errors).toEqual([expect.stringContaining('API-Token darauf Zugriff')]);
      });

      it('cancels no bill when the Cevi.DB still lists one of the registrations', async () => {
        mockHitobitoService.fetchListedParticipationIds.mockResolvedValue(new Set(['part-2']));

        const summary = await syncEmptyList();

        expect(mockParticipantRepo.update).not.toHaveBeenCalled();
        expect(summary.errors).toHaveLength(1);
      });

      it('cancels the bills when the Cevi.DB confirms that the event is empty', async () => {
        const summary = await syncEmptyList();

        expect(summary.removedCount).toBe(2);
        expect(summary.errors).toEqual([]);
      });
    });

    it('removes nothing when the Cevi.DB list could not be read', async () => {
      mockHitobitoService.fetchParticipations.mockRejectedValue(
        new Error('Cevi.DB meldet für Anlass event-1 5 Anmeldungen, abgerufen wurden 4.'),
      );
      mockParticipantRepo.findActiveForEvent.mockResolvedValue([billedRow()]);

      const summary = await syncParticipantsUseCase(
        mockParticipantRepo,
        mockHitobitoService,
        mockSettingsRepo,
        mockLogger,
      );

      expect(mockParticipantRepo.update).not.toHaveBeenCalled();
      expect(summary.errors).toHaveLength(1);
    });
  });

  const syncOne = (): ReturnType<typeof syncSingleParticipantUseCase> =>
    syncSingleParticipantUseCase(
      'doc-1',
      mockParticipantRepo,
      mockHitobitoService,
      mockSettingsRepo,
      mockLogger,
    );

  describe('syncing a single participant', () => {
    const others = ['part-2', 'part-3'].map((id) =>
      externalParticipant({ participationId: id, participantId: `user-${id}` }),
    );

    beforeEach(() => {
      mockParticipantRepo.findById.mockResolvedValue(
        billedRow({ status: 'pflichtangaben_missing', invoiceNumber: null, billCreatedDate: null }),
      );
      mockParticipantRepo.findByParticipationUuid.mockImplementation((uuid) =>
        Promise.resolve(
          uuid === 'part-1'
            ? billedRow({
                status: 'pflichtangaben_missing',
                invoiceNumber: null,
                billCreatedDate: null,
              })
            : null,
        ),
      );
      mockHitobitoService.fetchParticipationAnswers.mockResolvedValue(completeAnswers);
    });

    it('updates the row from its participation and reads no one else’s answers', async () => {
      mockHitobitoService.fetchParticipations.mockResolvedValue([
        ...others,
        externalParticipant({ town: 'Uster' }),
      ]);

      const summary = await syncOne();

      expect(mockHitobitoService.fetchParticipations).toHaveBeenCalledWith('group-1', 'event-1');
      expect(mockHitobitoService.fetchParticipationAnswers).toHaveBeenCalledTimes(1);
      expect(mockParticipantRepo.update).toHaveBeenCalledTimes(1);
      const update = updateOf(mockParticipantRepo.update, 'doc-1');
      expect(update?.status).toBe('new');
      expect(update?.town).toBe('Uster');
      expect(mockParticipantRepo.create).not.toHaveBeenCalled();
      expect(summary).toMatchObject({ changedCount: 1, errors: [] });
    });

    it('leaves a row the Cevi.DB no longer lists as it is and says so', async () => {
      mockHitobitoService.fetchParticipations.mockResolvedValue(others);

      const summary = await syncOne();

      expect(mockParticipantRepo.update).not.toHaveBeenCalled();
      expect(mockParticipantRepo.create).not.toHaveBeenCalled();
      expect(summary.removedCount).toBe(0);
      expect(summary.errors[0]).toContain('nicht mehr vorhanden');
    });

    it('does not call a registration gone when the Cevi.DB does not confirm it', async () => {
      mockHitobitoService.fetchParticipations.mockResolvedValue([]);
      mockHitobitoService.fetchListedParticipationIds.mockRejectedValue(
        new Error('API GET failed: 403 Forbidden'),
      );

      const summary = await syncOne();

      expect(mockParticipantRepo.update).not.toHaveBeenCalled();
      expect(summary.errors).toEqual([expect.stringContaining('API-Token darauf Zugriff')]);
    });

    it('refuses a row whose event no Hof carries any more', async () => {
      mockSettingsRepo.getHofEvents.mockResolvedValue([
        { eventId: 'event-2', eventName: 'Other', groupId: 'group-2' },
      ]);

      const summary = await syncOne();

      expect(mockHitobitoService.fetchParticipations).not.toHaveBeenCalled();
      expect(summary.relatedDocuments).toEqual(['hoefe']);
      expect(summary.errors).toHaveLength(1);
    });

    it.each([
      ['person', externalParticipant({ participantId: '' }), completeAnswers],
      ['answers', externalParticipant(), new Error('API GET failed: 503')],
    ])('writes nothing when the %s could not be read', async (_case, external, answers) => {
      mockHitobitoService.fetchParticipations.mockResolvedValue([external]);
      mockHitobitoService.fetchParticipationAnswers.mockImplementation(() =>
        answers instanceof Error ? Promise.reject(answers) : Promise.resolve(answers),
      );

      const summary = await syncOne();

      expect(summary.errors).toEqual([
        expect.stringContaining('Teilnahme part-1 konnte nicht synchronisiert werden'),
      ]);
      expect(mockParticipantRepo.update).not.toHaveBeenCalled();
      expect(mockParticipantRepo.create).not.toHaveBeenCalled();
    });
  });
});
