jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/redis', () => ({ redis: {} }));

import { auditLogPlugin } from '@/features/payload-cms/payload-cms/audit-log/audit-log-plugin';
import { COLLECTION_PERSONAL_DATA } from '@/features/payload-cms/payload-cms/audit-log/personal-data';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { CollectionConfig, Config } from 'payload';

/** Jest runs from the root of the repository. */
const ROOT = process.cwd();

/** Every collection of the config, as `payload generate:types` lists them; CI checks it is current. */
const payloadCollections = (): string[] => {
  const types = readFileSync(path.join(ROOT, 'src/features/payload-cms/payload-types.ts'), 'utf8');
  const config = types.slice(types.indexOf('export interface Config {'));
  const collections = config.slice(config.indexOf('\n  collections: {'));
  const block = collections.slice(0, collections.indexOf('\n  };'));
  return [...block.matchAll(/^ {4}'?([\w-]+)'?:/gm)].map(([, slug]) => slug ?? '');
};

describe('every collection has a decision about personal data', () => {
  const collections = payloadCollections();

  it('finds the collections', () => {
    expect(collections).toEqual(expect.arrayContaining(['users', 'form-submissions', 'exports']));
  });

  it.each(collections)('%s', (slug) => {
    expect(Object.keys(COLLECTION_PERSONAL_DATA)).toContain(slug);
  });

  it('decides nothing about a collection that is gone', () => {
    expect(
      Object.keys(COLLECTION_PERSONAL_DATA).filter((slug) => !collections.includes(slug)),
    ).toEqual([]);
  });

  it('records the reads and the refusals of each collection with personal data, and of no other', async () => {
    const configs = collections.map((slug): CollectionConfig => ({ slug, fields: [] }));
    await auditLogPlugin({ collections: configs } as unknown as Config);
    for (const collection of configs) {
      const isPersonal =
        (COLLECTION_PERSONAL_DATA as Record<string, string>)[collection.slug] === 'personal';
      // the deletion is recorded for every collection, the read only for those
      expect([collection.slug, collection.hooks?.afterOperation?.length]).toEqual([
        collection.slug,
        isPersonal ? 2 : 1,
      ]);
      expect([collection.slug, collection.hooks?.afterError?.length ?? 0]).toEqual([
        collection.slug,
        isPersonal ? 1 : 0,
      ]);
    }
  });
});
