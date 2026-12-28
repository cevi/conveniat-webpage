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

/** A Cevi.DB client whose `people.json` answers with a status and whose roles API has pages. */
const clientWithRoles = (status: number, pages: unknown[]): HitobitoClient => {
  const apiRequest = jest.fn();
  for (const page of pages) apiRequest.mockResolvedValueOnce(page);
  return {
    config: { apiToken: 'token', baseUrl: 'https://db.cevi.ch' },
    getFrontendHeaders: (): Record<string, string> => ({}),
    frontendRequest: jest
      .fn()
      .mockResolvedValue({ response: { ok: status === 200, status }, body: '{}' }),
    apiRequest,
  } as unknown as HitobitoClient;
};

const roleResource = (personId: number, groupId = 5001): unknown => ({
  attributes: { person_id: personId, group_id: groupId, name: 'Externe/-r', type: 'Externer' },
});

describe('GroupService.listRoles', () => {
  it('reads the roles of every page', async () => {
    const client = clientWithRoles(200, [
      { data: [roleResource(11)], links: { next: '/api/roles?page=2' } },
      { data: [roleResource(12)], links: {} },
    ]);

    await expect(new GroupService(client).listRoles('5001')).resolves.toEqual([
      { personId: 11, roleName: 'Externe/-r', roleClass: 'Externer' },
      { personId: 12, roleName: 'Externe/-r', roleClass: 'Externer' },
    ]);
  });

  it('knows no roles of a group the token may not see in full', async () => {
    // the roles API would answer with the few people the token happens to see
    const client = clientWithRoles(403, [{ data: [roleResource(11)] }]);

    await expect(new GroupService(client).listRoles('5001')).resolves.toBeUndefined();
  });

  it('throws on an outage, another shape or roles of another group', async () => {
    await expect(new GroupService(clientWithRoles(502, [])).listRoles('5001')).rejects.toThrow(
      '502',
    );
    await expect(new GroupService(clientWithRoles(200, [{}])).listRoles('5001')).rejects.toThrow(
      'unexpected shape',
    );
    await expect(
      new GroupService(clientWithRoles(200, [{ data: [roleResource(11, 6001)] }])).listRoles(
        '5001',
      ),
    ).rejects.toThrow('unexpected shape');
  });
});
