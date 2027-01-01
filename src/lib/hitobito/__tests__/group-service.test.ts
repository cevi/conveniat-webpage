import type { HitobitoClient } from '@/lib/hitobito/client';
import { GroupService } from '@/lib/hitobito/services/group.service';

/** A Cevi.DB client whose `people.json` of a group answers with the given body. */
const clientReturning = (body: unknown): HitobitoClient =>
  ({
    config: { apiToken: 'token', baseUrl: 'https://db.cevi.ch' },
    getFrontendHeaders: (): Record<string, string> => ({}),
    frontendRequest: jest
      .fn()
      .mockResolvedValue({ response: { ok: true, status: 200 }, body: JSON.stringify(body) }),
  }) as unknown as HitobitoClient;

describe('GroupService.listPeopleWithRole', () => {
  it('lists the leaders of a Gremium, not its members', async () => {
    const groups = new GroupService(
      clientReturning({
        people: [
          { id: 11, email: 'Leitung@cevi.ch', links: { roles: ['1'] } },
          { id: 12, email: 'mitglied@cevi.ch', links: { roles: ['2'] } },
          { id: 13, links: { roles: [1] } },
        ],
        linked: {
          roles: [
            { id: '1', role_class: 'Group::DachverbandGremium::Leitung' },
            { id: '2', role_class: 'Group::DachverbandGremium::Mitglied' },
          ],
        },
      }),
    );

    await expect(
      groups.listPeopleWithRole('5001', 'Group::DachverbandGremium::Leitung'),
    ).resolves.toMatchObject([
      { personId: '11', email: 'leitung@cevi.ch' },
      { personId: '13', email: '' },
    ]);
  });
});

describe('GroupService refusing what it cannot trust', () => {
  it('throws on an answer of another shape instead of reporting nobody', async () => {
    const groups = new GroupService(clientReturning({ people: 'not a list' }));

    await expect(
      groups.listPeopleWithRole('5001', 'Group::DachverbandGremium::Leitung'),
    ).rejects.toThrow('unexpected shape');
  });

  it('sends nothing for a group id that is not a number', async () => {
    const frontendRequest = jest.fn();
    const groups = new GroupService({
      config: { apiToken: 'token', baseUrl: 'https://db.cevi.ch' },
      getFrontendHeaders: (): Record<string, string> => ({}),
      frontendRequest,
    } as unknown as HitobitoClient);

    await expect(
      groups.listPeopleWithRole('../people/1', 'Group::DachverbandGremium::Leitung'),
    ).rejects.toThrow('Not a Cevi.DB group id');
    expect(frontendRequest).not.toHaveBeenCalled();
  });
});

describe('GroupService.listPeopleWithRole across pages', () => {
  it('reads every page Cevi.DB links, each with its own roles', async () => {
    const pages = [
      {
        next_page_link: 'https://db.cevi.ch/groups/5001/people.json?page=2',
        people: [{ id: 11, email: 'a@cevi.ch', links: { roles: ['1'] } }],
        linked: { roles: [{ id: '1', role_class: 'Group::DachverbandGremium::Leitung' }] },
      },
      {
        people: [{ id: 21, email: 'b@cevi.ch', links: { roles: ['7'] } }],
        linked: { roles: [{ id: '7', role_class: 'Group::DachverbandGremium::Leitung' }] },
      },
    ];
    const frontendRequest = jest.fn();
    for (const page of pages) {
      frontendRequest.mockResolvedValueOnce({
        response: { ok: true, status: 200 },
        body: JSON.stringify(page),
      });
    }
    const groups = new GroupService({
      config: { apiToken: 'token', baseUrl: 'https://db.cevi.ch' },
      getFrontendHeaders: (): Record<string, string> => ({}),
      frontendRequest,
    } as unknown as HitobitoClient);

    const leaders = await groups.listPeopleWithRole('5001', 'Group::DachverbandGremium::Leitung');

    expect(leaders.map(({ personId }) => personId)).toEqual(['11', '21']);
    expect(frontendRequest).toHaveBeenLastCalledWith(
      'GET',
      'https://db.cevi.ch/groups/5001/people.json?page=2',
      expect.anything(),
    );
  });
});

const TOKEN_LAYER_ID = '4000';

/** The answer of `/api/groups/:id`; the id is a string there, the layer a number. */
const groupInLayer = (layerGroupId: unknown, id = '5001'): unknown => ({
  data: { id, type: 'groups', attributes: { name: 'Gruppe', layer_group_id: layerGroupId } },
});

/**
 * A Cevi.DB client whose JSON:API gives the answers in turn, the group first and then the pages
 * of its roles. An `Error` stands for an answer that is not a 200.
 */
const clientAnswering = (
  answers: unknown[],
  tokenLayerId = TOKEN_LAYER_ID,
): { client: HitobitoClient; apiRequest: jest.Mock; frontendRequest: jest.Mock } => {
  const apiRequest = jest.fn();
  for (const answer of answers) {
    if (answer instanceof Error) apiRequest.mockRejectedValueOnce(answer);
    else apiRequest.mockResolvedValueOnce(answer);
  }
  const frontendRequest = jest.fn();
  const client = {
    config: { apiToken: 'token', baseUrl: 'https://db.cevi.ch', tokenLayerId },
    apiRequest,
    frontendRequest,
  } as unknown as HitobitoClient;
  return { client, apiRequest, frontendRequest };
};

const ROLE_CLASS = 'Group::MitgliederorganisationExterne::Adressverwalter';

const roleResource = (personId: number, groupId = 5001, type = ROLE_CLASS): unknown => ({
  attributes: { person_id: personId, group_id: groupId, name: 'Adressverwalter/-in', type },
});

const personResource = (id: number, attributes: Record<string, unknown> = {}): unknown => ({
  id: String(id),
  type: 'people',
  attributes: { email: `person${String(id)}@example.com`, ...attributes },
});

/** Both reads of `/api/roles`, which must refuse the same answers. */
const READS: [string, (groups: GroupService) => Promise<unknown>][] = [
  ['listRoles', (groups): Promise<unknown> => groups.listRoles('5001')],
  ['listRoleHolders', (groups): Promise<unknown> => groups.listRoleHolders('5001', ROLE_CLASS)],
];

describe.each(READS)('GroupService.%s refusing what it cannot trust', (_name, read) => {
  it.each([
    ['an outage', new Error('API GET failed: 502')],
    ['an empty answer', {}],
    ['a group without a layer', groupInLayer(null)],
    ['another group', groupInLayer(4000, '6001')],
  ])('throws when the layer check meets %s, and reads no roles', async (_case, answer) => {
    const { client, apiRequest } = clientAnswering([answer, { data: [] }]);

    await expect(read(new GroupService(client))).rejects.toThrow();
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('throws without a configured layer', async () => {
    const { client, apiRequest } = clientAnswering([groupInLayer(4000)], '');

    await expect(read(new GroupService(client))).rejects.toThrow('CEVIDB_TOKEN_LAYER_ID');
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it.each([
    ['an outage', new Error('API GET failed: 502')],
    ['another shape', {}],
    ['roles of another group', { data: [roleResource(11, 6001)], included: [personResource(11)] }],
  ])('throws when the roles are %s, also on a later page', async (_case, answer) => {
    const firstPage = {
      data: [roleResource(12)],
      included: [personResource(12)],
      links: { next: '/api/roles?page=2' },
    };

    await expect(
      read(new GroupService(clientAnswering([groupInLayer(4000), answer]).client)),
    ).rejects.toThrow();
    await expect(
      read(new GroupService(clientAnswering([groupInLayer(4000), firstPage, answer]).client)),
    ).rejects.toThrow();
  });
});

describe('GroupService.listRoles', () => {
  it('reads the roles of every page, with the API token alone', async () => {
    const { client, apiRequest, frontendRequest } = clientAnswering([
      groupInLayer(4000),
      { data: [roleResource(11)], links: { next: '/api/roles?page=2' } },
      { data: [roleResource(12), roleResource(12, 5001, 'Externer')], links: {} },
    ]);

    await expect(new GroupService(client).listRoles('5001')).resolves.toEqual([
      { personId: 11, roleName: 'Adressverwalter/-in', roleClass: ROLE_CLASS },
      { personId: 12, roleName: 'Adressverwalter/-in', roleClass: ROLE_CLASS },
      { personId: 12, roleName: 'Adressverwalter/-in', roleClass: 'Externer' },
    ]);
    expect(apiRequest).toHaveBeenLastCalledWith('GET', '/api/roles?page=2', {});
    expect(frontendRequest).not.toHaveBeenCalled();
  });

  it('knows no roles of a group the token may not see in full', async () => {
    // the roles API would answer with the few people the token happens to see
    const { client } = clientAnswering([groupInLayer(1), { data: [roleResource(11)] }]);

    await expect(new GroupService(client).listRoles('5001')).resolves.toBeUndefined();
  });
});

describe('GroupService.listRoleHolders', () => {
  it('lists each person of every page once, with what Cevi.DB has of them', async () => {
    const { client, frontendRequest } = clientAnswering([
      groupInLayer(4000),
      {
        data: [roleResource(11), roleResource(12)],
        included: [
          personResource(11, {
            email: ' Anna@Example.com ',
            first_name: 'Anna',
            last_name: 'Muster',
            nickname: 'Flink',
            picture: 'https://db.cevi.ch/profile.png',
          }),
          personResource(12, { email: null }),
        ],
        links: { next: '/api/roles?page=2' },
      },
      {
        data: [roleResource(11), roleResource(13)],
        included: [11, 13].map((id) => personResource(id)),
      },
    ]);

    const holders = await new GroupService(client).listRoleHolders('5001', ROLE_CLASS);

    expect(holders.map(({ personId }) => personId)).toEqual(['11', '12', '13']);
    expect(holders[1]).toEqual({
      personId: '12',
      email: '',
      firstName: '',
      lastName: '',
      nickname: '',
      picture: '',
    });
    expect(frontendRequest).not.toHaveBeenCalled();
  });

  it('throws for a group the token may not see in full, instead of a shorter list', async () => {
    const { client, apiRequest } = clientAnswering([
      groupInLayer(1),
      { data: [roleResource(11)], included: [personResource(11)] },
    ]);

    await expect(new GroupService(client).listRoleHolders('5001', ROLE_CLASS)).rejects.toThrow(
      'may not see all people',
    );
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['without its person', { data: [roleResource(11)], included: [personResource(12)] }],
    [
      'of another type',
      { data: [roleResource(11, 5001, 'Externer')], included: [personResource(11)] },
    ],
  ])('throws on a role %s', async (_case, page) => {
    const { client } = clientAnswering([groupInLayer(4000), page]);

    await expect(new GroupService(client).listRoleHolders('5001', ROLE_CLASS)).rejects.toThrow();
  });
});
