/** @jest-environment node */

// the errors pull in Payload's translations, which Jest cannot load
jest.mock('../../../../../../node_modules/payload/dist/errors/index.js', () => ({
  ValidationError: class ValidationError extends Error {},
}));
// the whole of Payload, of which the function copies a document only
jest.mock('../../../../../../node_modules/payload/dist/index.js', () => ({
  deepCopyObjectSimple: (value: unknown): unknown => structuredClone(value),
}));

// Payload does not export the function, and it is what `patches/payload.patch` changes
import { updateOperation } from '../../../../../../node_modules/payload/dist/globals/operations/update.js';

/** A link whose target only an editor may read, like a page. */
const link = {
  name: 'link',
  type: 'text',
  validate: (_: unknown, { overrideAccess }: { overrideAccess?: boolean }): true | string =>
    overrideAccess === true || 'The link target is not readable',
};

const header = {
  slug: 'header',
  access: { update: (): boolean => true },
  fields: [link],
  flattenedFields: [link],
};

const save = async (overrideAccess?: boolean): Promise<unknown> =>
  updateOperation({
    slug: 'header',
    data: { link: 'page' },
    depth: 0,
    disableTransaction: true,
    globalConfig: header,
    overrideAccess,
    overrideLock: true,
    req: {
      context: {},
      locale: 'de',
      t: (key: string): string => key,
      i18n: { language: 'de', t: (key: string): string => key },
      payload: {
        config: { localization: false, globals: [header], collections: [] },
        collections: {},
        db: {
          findGlobal: () => Promise.resolve({ link: 'old' }),
          updateGlobal: ({ data }: { data: unknown }) => Promise.resolve(data),
        },
        logger: { error: jest.fn() },
      },
    },
  } as unknown as Parameters<typeof updateOperation>[0]);

describe('the links of a global', () => {
  it('are checked without access rules when the write skips them, as the seed does', async () => {
    await expect(save(true)).resolves.toMatchObject({ link: 'page' });
  });

  it('are checked with the rights of whoever saves in the admin panel', async () => {
    await expect(save(false)).rejects.toThrow();
    await expect(save()).rejects.toThrow();
  });
});
