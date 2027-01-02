import { up } from '@/features/payload-cms/payload-cms/migrations/20270102_090000_drop_published_status_indexes';
import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/** Runs the migration on a database with these indexes and returns the names of those left. */
const indexesLeft = async (
  database: Record<string, Record<string, object>>,
): Promise<Record<string, string[]>> => {
  const stored = structuredClone(database);
  const db = {
    listCollections: (): object => ({
      toArray: (): Promise<object[]> =>
        Promise.resolve(Object.keys(stored).map((name) => ({ name }))),
    }),
    collection: (name: string): object => ({
      indexes: (): Promise<object[]> =>
        name.startsWith('system.')
          ? Promise.reject(new Error(`not authorized to execute listIndexes on ${name}`))
          : Promise.resolve(
              Object.entries(stored[name] ?? {}).map(([index, key]) => ({ name: index, key })),
            ),
      dropIndex: (index: string): Promise<void> => {
        Reflect.deleteProperty(stored[name] ?? {}, index);
        return Promise.resolve();
      },
    }),
  };
  const payload = { db: { connection: { db } }, logger: { info: jest.fn() } };
  await up({ payload } as unknown as MigrateUpArgs);
  return Object.fromEntries(
    Object.entries(stored).map(([name, indexes]) => [name, Object.keys(indexes)]),
  );
};

describe('drop the indexes on the published status', () => {
  it('drops them from documents, versions and collections Payload never reads', async () => {
    expect(
      await indexesLeft({
        'helper-jobs': {
          _id_: { _id: 1 },
          status: { '_localized_status.de.published': 1, updatedAt: -1 },
        },
        '_helper-jobs_versions': {
          parent_1: { parent: 1 },
          status: { parent: 1, 'version._localized_status.fr.published': 1, updatedAt: -1 },
        },
        'generic-page': { status: { internalPageName: 1, '_localized_status.en.published': 1 } },
      }),
    ).toEqual({
      'helper-jobs': ['_id_'],
      '_helper-jobs_versions': ['parent_1'],
      'generic-page': [],
    });
  });

  it('keeps every other index, the one on the status of the whole document included', async () => {
    expect(
      await indexesLeft({
        'generic-pages': { _status_1: { _status: 1 }, 'seo.urlSlug.de_1': { 'seo.urlSlug.de': 1 } },
      }),
    ).toEqual({ 'generic-pages': ['_status_1', 'seo.urlSlug.de_1'] });
  });

  it('leaves out the collections of MongoDB itself, which the app may not read', async () => {
    expect(
      await indexesLeft({
        'system.profile': {},
        'helper-jobs': { status: { '_localized_status.de.published': 1 } },
      }),
    ).toEqual({ 'system.profile': [], 'helper-jobs': [] });
  });
});
