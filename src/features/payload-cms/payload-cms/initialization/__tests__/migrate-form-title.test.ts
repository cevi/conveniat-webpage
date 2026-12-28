import { migrateFormTitles } from '@/features/payload-cms/payload-cms/initialization/migrate-form-title';
import type { BasePayload } from 'payload';

type Document = Record<string, unknown>;

/** A raw Mongo collection holding `documents`, as the migration reads and writes it. */
const collectionOf = (documents: Document[]): { find: jest.Mock; updateOne: jest.Mock } => ({
  find: jest.fn().mockReturnValue(documents),
  updateOne: jest.fn().mockResolvedValue({ matchedCount: 1 }),
});

const payloadOf = (
  forms: ReturnType<typeof collectionOf>,
  versions = collectionOf([]),
): BasePayload =>
  ({
    db: {
      collections: { forms: { collection: forms } },
      versions: { forms: { collection: versions } },
    },
    logger: { info: jest.fn(), error: jest.fn() },
  }) as unknown as BasePayload;

/** What the migration writes to one form. */
const updateOf = async (form: Document): Promise<unknown> => {
  const forms = collectionOf([{ _id: 'a', ...form }]);
  await migrateFormTitles(payloadOf(forms));
  return (forms.updateOne.mock.calls as unknown[][])[0]?.[1];
};

describe('migrateFormTitles', () => {
  it.each([
    [{ en: 'Contact', fr: 'Contact FR', de: 'Kontakt' }, 'Kontakt'],
    [{ en: 'Contact', fr: 'Contact FR' }, 'Contact FR'],
    [{ en: 'Contact', fr: ' ', de: '' }, 'Contact'],
  ])('%j becomes %s', async (title, kept) => {
    expect(await updateOf({ title })).toEqual({ $set: { title: kept } });
  });

  it('removes the title of a draft that has none in any language', async () => {
    expect(await updateOf({ title: { de: '' } })).toEqual({ $unset: { title: '' } });
  });

  it('leaves a title that is one name already alone', async () => {
    expect(await updateOf({ title: 'Kontakt' })).toBeUndefined();
  });

  it('migrates versions and clears the publishing status worked out per language', async () => {
    const versions = collectionOf([{ _id: 'v', version: { title: { de: 'Kontakt' } } }]);
    await migrateFormTitles(payloadOf(collectionOf([]), versions));

    expect(versions.updateOne).toHaveBeenCalledWith(
      { _id: 'v', 'version.title': { de: 'Kontakt' } },
      {
        $set: { 'version.title': 'Kontakt' },
        $unset: { 'version._publishing_status_cache': '' },
      },
    );
  });

  describe('on the Hof dashboard', () => {
    const title = { de: 'Hofbauten', fr: 'Constructions', en: 'Hofbauten' };

    it.each([
      ['no title there', undefined, { fr: 'Constructions' }],
      ['an empty title there', { de: null, fr: '' }, { de: null, fr: 'Constructions' }],
    ])('keeps the text shown with %s', async (_, own, expected) => {
      expect(await updateOf({ title, hofDashboard: { area: 'infra', title: own } })).toEqual({
        $set: { title: 'Hofbauten', 'hofDashboard.title': expected },
      });
    });

    it.each([
      ['a German title there', { area: 'infra', title: { de: 'Bauten' } }],
      ['a title there in that language', { area: 'infra', title: { fr: 'Bâtiments' } }],
      ['the form off the dashboard', { area: '' }],
    ])('adds none with %s', async (_, hofDashboard) => {
      expect(await updateOf({ title, hofDashboard })).toEqual({ $set: { title: 'Hofbauten' } });
    });
  });

  it('migrates the other documents and then fails, so the next start retries the failed one', async () => {
    const forms = collectionOf([
      { _id: 'a', title: { de: 'A' } },
      { _id: 'b', title: { de: 'B' } },
    ]);
    forms.updateOne.mockRejectedValueOnce(new Error('write conflict'));
    const versions = collectionOf([{ _id: 'v', version: { title: { de: 'A' } } }]);

    await expect(migrateFormTitles(payloadOf(forms, versions))).rejects.toThrow('1 form documents');
    expect(forms.updateOne).toHaveBeenCalledTimes(2);
    expect(versions.updateOne).toHaveBeenCalledTimes(1);
  });
});
