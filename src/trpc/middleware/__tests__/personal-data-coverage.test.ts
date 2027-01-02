jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('next/headers', () => ({ headers: jest.fn() }));

import { auditLogPlugin } from '@/features/payload-cms/payload-cms/audit-log/audit-log-plugin';
import {
  COLLECTION_PERSONAL_DATA,
  PRISMA_MODEL_PERSONAL_DATA,
} from '@/features/payload-cms/payload-cms/audit-log/personal-data';
import { PERSONAL_DATA_PROCEDURES } from '@/trpc/middleware/audit-personal-data';
import { readdirSync, readFileSync } from 'node:fs';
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

const prismaModels = (): string[] => {
  const directory = path.join(ROOT, 'prisma/schema');
  return readdirSync(directory)
    .filter((file) => file.endsWith('.prisma'))
    .flatMap((file) => [
      ...readFileSync(path.join(directory, file), 'utf8').matchAll(/^model (\w+) \{/gm),
    ])
    .map(([, name]) => name ?? '');
};

const sourceFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return entry.name.endsWith('.ts') ? [full] : [];
  });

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

describe('every model of Postgres has a decision about personal data', () => {
  const models = prismaModels();
  const decided = PRISMA_MODEL_PERSONAL_DATA as Record<string, string>;

  it.each(models)('%s', (model) => {
    expect(Object.keys(decided)).toContain(model);
  });

  it('decides nothing about a model that is gone', () => {
    expect(Object.keys(decided).filter((model) => !models.includes(model))).toEqual([]);
  });

  const audited = Object.keys(decided).filter((model) => decided[model] === 'audited');
  it.each(audited)('%s is read by an audited procedure', (model) => {
    const procedures = Object.entries(PERSONAL_DATA_PROCEDURES).filter(([, audit]) =>
      (audit.models as readonly string[]).includes(model),
    );
    expect(procedures).not.toEqual([]);
  });
});

describe('the audited procedures', () => {
  const app = readFileSync(path.join(ROOT, 'src/trpc/routers/_app.ts'), 'utf8');
  const routers = new Set([...app.matchAll(/^ {2}(\w+): \w+Router,$/gm)].map(([, key]) => key));
  const sources = sourceFiles(path.join(ROOT, 'src/features')).map((file) =>
    readFileSync(file, 'utf8'),
  );

  it.each(Object.keys(PERSONAL_DATA_PROCEDURES))('%s exists', (procedure) => {
    const [router] = procedure.split('.');
    const name = procedure.split('.').at(-1) ?? '';
    expect(routers).toContain(router);
    const key = new RegExp(`^\\s+${name}(: |,$)`, 'm');
    expect(sources.some((source) => key.test(source))).toBe(true);
  });
});
