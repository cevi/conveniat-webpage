/** @jest-environment node */

// the errors pull in Payload's translations, which Jest cannot load
jest.mock('../../../../../../node_modules/payload/dist/errors/index.js', () => ({}));

// Payload does not export the function, and it is what `patches/payload.patch` changes
import { afterRead } from '../../../../../../node_modules/payload/dist/fields/hooks/afterRead/index.js';

type Row = Record<string, unknown>;

const fields = [
  { name: 'steps', type: 'array', localized: true, fields: [{ name: 'title', type: 'text' }] },
];

/** What a reader in `locale` gets of a stored document. */
const read = async (
  steps: Row,
  locale: string,
  fallbackLocale: string | null,
): Promise<unknown> => {
  const document = await afterRead({
    collection: { slug: 'blocks', fields, flattenedFields: fields },
    context: {},
    depth: 0,
    doc: { steps },
    draft: false,
    fallbackLocale,
    global: null,
    locale,
    overrideAccess: true,
    req: { payload: { config: { defaultDepth: 0, maxDepth: 1, localization: {} } } },
    showHiddenFields: false,
  } as unknown as Parameters<typeof afterRead>[0]);
  return document['steps'];
};

const german = [{ title: 'Einwärmen' }];

describe('a list of a programme block in another language', () => {
  it('shows the German rows when the language was saved without any', async () => {
    expect(await read({ de: german, en: [] }, 'en', 'de')).toEqual(german);
    expect(await read({ de: german }, 'en', 'de')).toEqual(german);
  });

  it('keeps the rows the language has', async () => {
    const english = [{ title: 'Warm-up' }];
    expect(await read({ de: german, en: english }, 'en', 'de')).toEqual(english);
  });

  it('stays empty where the reader asks for no other language, as the admin panel does', async () => {
    expect(await read({ de: german, en: [] }, 'en', null)).toBeNull();
  });
});
