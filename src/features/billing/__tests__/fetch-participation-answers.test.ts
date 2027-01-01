import { HitobitoServiceAdapter } from '@/features/billing/adapters/hitobito-service.adapter';
import type { HitobitoClient } from '@/lib/hitobito/client';

const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

/** The answers come from the legacy list; the browser session must not be used for a read. */
const frontendRequest = jest.fn().mockRejectedValue(new Error('read through the browser session'));

const adapterWith = (apiRequest: jest.Mock): HitobitoServiceAdapter =>
  new HitobitoServiceAdapter(
    {
      config: { baseUrl: 'https://db.cevi.ch', apiToken: 'token', browserCookie: 'cookie' },
      apiRequest,
      frontendRequest,
      submitRailsForm: jest.fn(),
      getFrontendHeaders: (): Record<string, string> => ({}),
    } as unknown as HitobitoClient,
    logger,
  );

/** A client whose JSON:API carries no answers, and whose legacy list answers with `readPage`. */
const adapterWithLegacyList = (
  readPage: (page: string) => Promise<unknown>,
): { adapter: HitobitoServiceAdapter; readPage: jest.Mock } => {
  const readPageMock = jest.fn(readPage);
  const apiRequest = jest.fn(
    (_method: string, path: string, options?: { params?: Record<string, string> }) =>
      path === '/groups/7/events/42/participations.json'
        ? readPageMock(options?.params?.['page'] ?? '')
        : Promise.resolve({ data: { attributes: { active: true } } }),
  );
  return { adapter: adapterWith(apiRequest), readPage: readPageMock };
};

describe('HitobitoServiceAdapter.fetchParticipationAnswers', () => {
  beforeEach(() => jest.clearAllMocks());

  it('finds the answers of a registration past the first page, and reads the list once', async () => {
    // Cevi.DB pages the legacy list at 50, so the 51st registration of a Hof is on page 2.
    const pages: Record<string, unknown> = {
      '1': {
        total_pages: 2,
        event_participations: [{ id: '1', links: { event_answers: ['11'] } }],
        linked: { event_answers: [{ id: '11', question: 'Essgewohnheit', answer: 'vegan' }] },
      },
      '2': {
        total_pages: 2,
        event_participations: [{ id: '900', links: { event_answers: ['12'] } }],
        linked: { event_answers: [{ id: '12', question: 'Essgewohnheit', answer: 'vegetarisch' }] },
      },
    };
    const { adapter, readPage } = adapterWithLegacyList((page) => Promise.resolve(pages[page]));

    await expect(adapter.fetchParticipationAnswers('42', '900', '7')).resolves.toEqual({
      Essgewohnheit: 'vegetarisch',
    });
    await expect(adapter.fetchParticipationAnswers('42', '1', '7')).resolves.toEqual({
      Essgewohnheit: 'vegan',
    });
    expect(readPage).toHaveBeenCalledTimes(2);
    expect(frontendRequest).not.toHaveBeenCalled();
  });

  it('keeps a blank answer, and answers empty for a registration without any', async () => {
    const { adapter } = adapterWithLegacyList(() =>
      Promise.resolve({
        total_pages: 1,
        event_participations: [
          { id: '900', links: { person: '1', event_answers: ['11'] } },
          { id: '901', links: { person: '2' } },
        ],
        linked: { event_answers: [{ id: '11', question: 'Essgewohnheit', answer: null }] },
      }),
    );

    await expect(adapter.fetchParticipationAnswers('42', '900', '7')).resolves.toEqual({
      Essgewohnheit: '',
    });
    await expect(adapter.fetchParticipationAnswers('42', '901', '7')).resolves.toEqual({});
  });

  // `apiRequest` answers `{}` for a body that is not JSON, like a maintenance page.
  it.each([
    ['is not readable', {}, 'Unreadable participations.json'],
    [
      'does not list the registration',
      { total_pages: 0, event_participations: [] },
      'Participation 900 is missing',
    ],
    [
      'links an answer it does not carry',
      {
        total_pages: 1,
        event_participations: [{ id: '900', links: { event_answers: ['11'] } }],
        linked: { event_answers: [] },
      },
      'Answer 11 of participation 900 is missing',
    ],
  ])('fails when the legacy list %s', async (_case, body, message) => {
    const { adapter } = adapterWithLegacyList(() => Promise.resolve(body));

    await expect(adapter.fetchParticipationAnswers('42', '900', '7')).rejects.toThrow(message);
  });

  it('fails when the legacy list cannot be reached, and reads it again the next time', async () => {
    let isDown = true;
    const { adapter } = adapterWithLegacyList(() =>
      isDown
        ? Promise.reject(new Error('API GET failed: 503'))
        : Promise.resolve({ total_pages: 1, event_participations: [{ id: '900' }] }),
    );

    await expect(adapter.fetchParticipationAnswers('42', '900', '7')).rejects.toThrow('503');
    isDown = false;
    await expect(adapter.fetchParticipationAnswers('42', '900', '7')).resolves.toEqual({});
  });
});

describe('HitobitoServiceAdapter.fetchListedParticipationIds', () => {
  it('lists the registrations of every page', async () => {
    const { adapter } = adapterWithLegacyList((page) =>
      Promise.resolve({ total_pages: 2, event_participations: [{ id: Number(page) }] }),
    );

    await expect(adapter.fetchListedParticipationIds('7', '42')).resolves.toEqual(
      new Set(['1', '2']),
    );
  });

  it('answers empty for an event without registrations', async () => {
    const { adapter } = adapterWithLegacyList(() =>
      Promise.resolve({ total_pages: 0, event_participations: [] }),
    );

    await expect(adapter.fetchListedParticipationIds('7', '42')).resolves.toEqual(new Set());
  });

  it('fails when the API token has no access to the event', async () => {
    const { adapter } = adapterWithLegacyList(() =>
      Promise.reject(new Error('API GET failed: 403 Forbidden')),
    );

    await expect(adapter.fetchListedParticipationIds('7', '42')).rejects.toThrow('403');
  });
});

const participationResource = (id: string): Record<string, unknown> => ({
  id,
  type: 'event_participations',
  attributes: { event_id: 42, active: true },
  relationships: { participant: { data: { id: `p${id}`, type: 'people' } } },
});

const personResource = (id: string): Record<string, unknown> => ({
  id: `p${id}`,
  type: 'people',
  attributes: { first_name: 'Anna', last_name: `Muster ${id}`, nickname: '' },
});

const participationPage = (
  ids: string[],
  total: number,
  next?: string,
): Record<string, unknown> => ({
  data: ids.map((id) => participationResource(id)),
  included: ids.map((id) => personResource(id)),
  links: next === undefined ? {} : { next },
  meta: { stats: { total: { count: total } } },
});

describe('HitobitoServiceAdapter.fetchParticipations without a person', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['names no person', { ...participationResource('2'), relationships: { participant: {} } }],
    ['names a person it does not include', participationResource('2')],
  ])('marks a registration as unreadable when Cevi.DB %s', async (_case, unreadable) => {
    const page = participationPage(['1'], 2);
    const apiRequest = jest.fn().mockResolvedValue({
      ...page,
      data: [participationResource('1'), unreadable],
    });

    const participations = await adapterWith(apiRequest).fetchParticipations('7', '42');

    // Still listed, or it would count as deregistered.
    expect(participations.map((p) => [p.participationId, p.participantId])).toEqual([
      ['1', 'p1'],
      ['2', ''],
    ]);
    expect(frontendRequest).not.toHaveBeenCalled();
  });
});

describe('HitobitoServiceAdapter.fetchParticipations pagination', () => {
  beforeEach(() => jest.clearAllMocks());

  it('collects every page', async () => {
    const apiRequest = jest
      .fn()
      .mockResolvedValueOnce(
        participationPage(['1', '2'], 3, '/api/event_participations?page[number]=2'),
      )
      .mockResolvedValueOnce(participationPage(['3'], 3));

    const participations = await adapterWith(apiRequest).fetchParticipations('7', '42');

    expect(participations.map((p) => p.participationId)).toEqual(['1', '2', '3']);
  });

  it('fails when the pages do not add up to the total Cevi.DB reports', async () => {
    // A registration that fell between two pages must not read as a deregistration: the
    // sync would cancel its bill.
    const apiRequest = jest
      .fn()
      .mockResolvedValueOnce(
        participationPage(['1', '2'], 4, '/api/event_participations?page[number]=2'),
      )
      .mockResolvedValueOnce(participationPage(['2', '3'], 4));

    await expect(adapterWith(apiRequest).fetchParticipations('7', '42')).rejects.toThrow(
      'Cevi.DB meldet für Anlass 42 4 Anmeldungen, abgerufen wurden 3.',
    );
  });

  it('fails when Cevi.DB reports no total to check the list against', async () => {
    const apiRequest = jest.fn().mockResolvedValue({ ...participationPage(['1'], 1), meta: {} });

    await expect(adapterWith(apiRequest).fetchParticipations('7', '42')).rejects.toThrow(
      'keine Gesamtzahl',
    );
  });
});
