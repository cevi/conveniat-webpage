import { HitobitoServiceAdapter } from '@/features/billing/adapters/hitobito-service.adapter';
import { HOF_ADMINISTRATOR_ROLE_CLASS } from '@/features/payload-cms/payload-cms/access-rules/hof-administrator-role';
import type { HitobitoClient } from '@/lib/hitobito/client';

const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

const GROUP_ID = 990_002;
const LAYER_ID = 990_001;

/** A Cevi.DB client with one Hof group in the given layer and its address manager roles. */
const clientWith = (
  layerGroupId: number,
  people: { id: number; attributes: Record<string, unknown> }[],
): HitobitoClient =>
  ({
    config: { apiToken: 'token', baseUrl: 'https://db.cevi.ch', tokenLayerId: String(LAYER_ID) },
    apiRequest: jest.fn((_method: string, path: string) =>
      Promise.resolve(
        path === '/api/roles'
          ? {
              data: people.map(({ id }) => ({
                attributes: {
                  person_id: id,
                  group_id: GROUP_ID,
                  name: 'Adressverwalter/-in',
                  type: HOF_ADMINISTRATOR_ROLE_CLASS,
                },
              })),
              included: people.map(({ id, attributes }) => ({
                id: String(id),
                type: 'people',
                attributes,
              })),
            }
          : { data: { id: String(GROUP_ID), attributes: { layer_group_id: layerGroupId } } },
      ),
    ),
  }) as unknown as HitobitoClient;

describe('HitobitoServiceAdapter.fetchAddressManagers', () => {
  it("names the Hof group's address managers, once per address", async () => {
    const client = clientWith(LAYER_ID, [
      {
        id: 1,
        attributes: {
          email: ' AV@Hof-Sued.ch ',
          first_name: 'Anna',
          last_name: 'Muster',
          nickname: 'Flink',
        },
      },
      { id: 2, attributes: { email: 'zweite@hof-sued.ch', first_name: 'Beat' } },
      // nobody can write to somebody without an address
      { id: 3, attributes: { email: null, first_name: 'Carla' } },
      { id: 4, attributes: { email: 'av@hof-sued.ch' } },
    ]);

    await expect(
      new HitobitoServiceAdapter(client, logger).fetchAddressManagers(String(GROUP_ID)),
    ).resolves.toEqual([
      { name: 'Anna Muster v/o Flink', email: 'av@hof-sued.ch' },
      { name: 'Beat', email: 'zweite@hof-sued.ch' },
    ]);
  });

  it('throws for a group the API token may not see in full', async () => {
    const client = clientWith(1, [{ id: 1, attributes: { email: 'av@hof-sued.ch' } }]);

    await expect(
      new HitobitoServiceAdapter(client, logger).fetchAddressManagers(String(GROUP_ID)),
    ).rejects.toThrow('may not see all people');
  });
});
