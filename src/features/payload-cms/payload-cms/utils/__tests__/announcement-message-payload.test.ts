jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://conveniat27.ch' },
}));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));

import { buildAnnouncementMessagePayload } from '@/features/payload-cms/payload-cms/utils/announcement-message-payload';
import type { Payload } from 'payload';

const image = (id: string, url: string): Record<string, unknown> => ({
  id,
  alt_de: `Alt ${id} de`,
  alt_en: `Alt ${id} en`,
  alt_fr: `Alt ${id} fr`,
  imageCaption_de: `Bildlegende ${id}`,
  sizes: { large: { url } },
});

const richText = (value: string): Record<string, unknown> => ({
  root: {
    type: 'root',
    children: [{ type: 'paragraph', children: [{ type: 'text', text: value }] }],
  },
});

const payloadWithImages = (imageDocuments: Record<string, unknown>[]): Payload =>
  ({
    find: jest.fn().mockResolvedValue({ docs: imageDocuments }),
  }) as unknown as Payload;

const withLink = (
  document_: Record<string, unknown>,
  fragment?: string,
): Record<string, unknown> => ({
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Mehr ' },
          {
            type: 'link',
            fields: { linkType: 'internal', doc: document_, fragment },
            children: [{ type: 'text', text: 'hier' }],
          },
        ],
      },
    ],
  },
});

const bodyOf = async (
  content: Partial<Record<string, unknown>>,
  documents: Record<string, unknown>[],
  locale = 'de',
): Promise<string | undefined> => {
  const result = await buildAnnouncementMessagePayload({
    payload: payloadWithImages(documents),
    announcement: { title: { [locale]: 'Titel' }, content },
  });
  return result[locale]?.body;
};

describe('buildAnnouncementMessagePayload', () => {
  it('renders title and body per locale', async () => {
    const result = await buildAnnouncementMessagePayload({
      payload: payloadWithImages([]),
      announcement: {
        title: { de: 'Titel', en: 'Title' },
        content: { de: richText('Inhalt'), en: richText('Content') },
      },
    });

    expect(result['de']).toEqual({ text: '*Titel*\n\nInhalt', title: 'Titel', body: 'Inhalt' });
    expect(result['en']).toEqual({ text: '*Title*\n\nContent', title: 'Title', body: 'Content' });
    expect(result['fr']).toBeUndefined();
  });

  it('leaves out a language the editor left empty', async () => {
    const result = await buildAnnouncementMessagePayload({
      payload: payloadWithImages([]),
      announcement: {
        title: { de: 'Titel', fr: '' },
        content: { de: richText('Inhalt'), fr: richText('') },
      },
    });

    expect(Object.keys(result)).toEqual(['de']);
  });

  it('attaches the images to every locale, with localized alt text and caption', async () => {
    const result = await buildAnnouncementMessagePayload({
      payload: payloadWithImages([image('a', '/api/images/file/a.webp')]),
      announcement: {
        title: { de: 'Titel', en: 'Title' },
        content: { de: richText('Inhalt'), en: richText('Content') },
      },
      imageReferences: ['a'],
    });

    expect(result['de']?.images).toEqual([
      { url: '/api/images/file/a.webp', alt: 'Alt a de', caption: 'Bildlegende a' },
    ]);
    // Only the German caption is maintained on the image, so the English one has none.
    expect(result['en']?.images).toEqual([{ url: '/api/images/file/a.webp', alt: 'Alt a en' }]);
  });

  it('keeps the order the editor picked, which `find` does not preserve', async () => {
    const result = await buildAnnouncementMessagePayload({
      payload: payloadWithImages([image('b', '/b.webp'), image('a', '/a.webp')]),
      announcement: { title: { de: 'Titel' }, content: { de: richText('Inhalt') } },
      imageReferences: ['a', 'b'],
    });

    expect(result['de']?.images?.map((entry) => entry.url)).toEqual(['/a.webp', '/b.webp']);
  });

  it('says the size of the image the chat shows, not that of the original', async () => {
    const photo = {
      ...image('a', '/a.webp'),
      width: 4032,
      height: 3024,
      sizes: { large: { url: '/a.webp', width: 1600, height: 1200 } },
    };
    const result = await buildAnnouncementMessagePayload({
      payload: payloadWithImages([photo]),
      announcement: { title: { de: 'Titel' }, content: {} },
      imageReferences: ['a'],
    });

    expect(result['de']?.images).toMatchObject([{ width: 1600, height: 1200 }]);
  });

  it('accepts populated image documents as well as ids', async () => {
    const result = await buildAnnouncementMessagePayload({
      payload: payloadWithImages([image('a', '/a.webp')]),
      announcement: { title: { de: 'Titel' }, content: { de: richText('Inhalt') } },
      imageReferences: [image('a', '/a.webp')],
    });

    expect(result['de']?.images).toHaveLength(1);
  });

  it('omits the images key when nothing is attached', async () => {
    const find = jest.fn();
    const result = await buildAnnouncementMessagePayload({
      payload: { find } as unknown as Payload,
      announcement: { title: { de: 'Titel' }, content: { de: richText('Inhalt') } },
    });

    expect(result['de']).not.toHaveProperty('images');
    expect(find).not.toHaveBeenCalled();
  });

  describe('internal links', () => {
    it.each([
      ['a block', 'camp-schedule-entry', 'https://conveniat27.ch/app/schedule?id=a'],
      ['a place', 'camp-map-annotations', 'https://conveniat27.ch/app/map?locationId=a'],
    ])('keeps a link to %s', async (_, relationTo, url) => {
      const expected = `Mehr [hier](${url})`;
      expect(await bodyOf({ de: withLink({ relationTo, value: 'a' }) }, [{ id: 'a' }])).toBe(
        expected,
      );
      // Payload hands the hook the populated document instead of its id
      expect(
        await bodyOf({ de: withLink({ relationTo, value: { id: 'a' } }) }, [{ id: 'a' }]),
      ).toBe(expected);
    });

    it('links to a page in the language of the text', async () => {
      const page = [{ id: 'a', seo: { urlSlug: 'infos' } }];
      const link = withLink({ relationTo: 'generic-page', value: 'a' }, 'anreise');
      expect(await bodyOf({ de: link }, page)).toBe(
        'Mehr [hier](https://conveniat27.ch/infos#anreise)',
      );
      expect(await bodyOf({ fr: link }, page, 'fr')).toBe(
        'Mehr [hier](https://conveniat27.ch/fr/infos#anreise)',
      );
    });

    it('keeps the address of a file with brackets in its name whole', async () => {
      const file = [{ id: 'a', url: '/api/documents/file/plan(2).pdf' }];
      expect(await bodyOf({ de: withLink({ relationTo: 'documents', value: 'a' }) }, file)).toBe(
        'Mehr [hier](https://conveniat27.ch/api/documents/file/plan%282%29.pdf)',
      );
    });

    it('leaves the text of a link whose target was deleted', async () => {
      const link = withLink({ relationTo: 'camp-schedule-entry', value: 'a' });
      expect(await bodyOf({ de: link }, [])).toBe('Mehr hier');
    });
  });

  it('names whom a limited push is for, and nothing for the whole channel', async () => {
    const documents: Record<string, Record<string, unknown>[]> = {
      quartiere: [
        { id: 'q5', name: 'Quartier 5 - Greif', number: 5, rufname: 'Greif' },
        { id: 'q3', name: 'Quartier 3 - Wolpertinger', number: 3, rufname: 'Wolpertinger' },
      ],
      hoefe: [{ id: 'uster', name: 'Cevi Uster' }],
    };
    const payload = {
      find: jest.fn(({ collection }: { collection: string }) =>
        Promise.resolve({ docs: documents[collection] ?? [] }),
      ),
    } as unknown as Payload;
    const announcement = {
      title: { de: 'Titel', fr: 'Titre' },
      content: { de: richText('Inhalt'), fr: richText('Contenu') },
      pushQuartiere: ['q5', 'q3'],
      pushHoefe: ['uster'],
      pushCeviGroups: [{ groupId: 77, groupName: 'Ressort Bau' }, { groupId: 78 }],
    };

    const limited = await buildAnnouncementMessagePayload({
      payload,
      announcement: { ...announcement, pushAudience: 'selection' },
    });
    expect(limited['de']?.audience?.quartiere.map(({ number }) => number)).toEqual([3, 5]);
    expect(limited['de']?.audience?.names).toEqual(['Cevi Uster', 'Ressort Bau', 'Gruppe 78']);
    expect(limited['fr']?.audience?.names).toEqual(['Cevi Uster', 'Ressort Bau', 'Groupe 78']);

    const toEverybody = await buildAnnouncementMessagePayload({
      payload,
      announcement: { ...announcement, pushAudience: 'all' },
    });
    expect(toEverybody['de']).not.toHaveProperty('audience');
  });

  it('carries the id of a forum post in every language', async () => {
    const forumPost = '3f0c1c1e-8a55-4c39-9d53-0f0a4b8f2f11';
    const result = await buildAnnouncementMessagePayload({
      payload: payloadWithImages([]),
      announcement: { title: { de: 'Titel', fr: 'Titre' }, forumPost },
    });
    expect(result['de']?.forumPost).toBe(forumPost);
    expect(result['fr']?.forumPost).toBe(forumPost);
  });

  it.each([['kein Beitrag'], [''], [null]])(
    'leaves out %j, which is no post',
    async (forumPost) => {
      const result = await buildAnnouncementMessagePayload({
        payload: payloadWithImages([]),
        announcement: { title: { de: 'Titel' }, forumPost },
      });
      expect(result['de']).not.toHaveProperty('forumPost');
    },
  );
});
