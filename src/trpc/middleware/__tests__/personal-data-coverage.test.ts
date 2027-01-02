jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('next/headers', () => ({ headers: jest.fn() }));

import { PRISMA_MODEL_PERSONAL_DATA } from '@/features/payload-cms/payload-cms/audit-log/personal-data';
import { PERSONAL_DATA_PROCEDURES } from '@/trpc/middleware/audit-personal-data';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** Jest runs from the root of the repository. */
const ROOT = process.cwd();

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
