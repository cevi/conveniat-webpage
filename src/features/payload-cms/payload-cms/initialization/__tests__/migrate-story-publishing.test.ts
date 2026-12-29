import { migrateStoryPublishing } from '@/features/payload-cms/payload-cms/initialization/migrate-story-publishing';
import type { BasePayload } from 'payload';

type Document = Record<string, unknown>;

/** Runs the migration on the events of a database and returns what it holds then. */
const migrate = async (
  events: Document[],
  versions: Document[] = [],
): Promise<{ events: Document[]; versions: Document[] }> => {
  const stored = { events: structuredClone(events), versions: structuredClone(versions) };
  const payload = {
    db: {
      collections: {
        'story-events': {
          collection: {
            // the entries without a status
            find: (): Document[] => stored.events.filter((event) => !('_status' in event)),
            updateOne: ({ _id }: Document, { $set }: { $set: Document }): Promise<Document> => {
              const event = stored.events.find((candidate) => candidate['_id'] === _id);
              return Promise.resolve(Object.assign(event ?? {}, $set));
            },
          },
        },
      },
      versions: {
        'story-events': {
          collection: {
            countDocuments: ({ parent }: Document): Promise<number> =>
              Promise.resolve(stored.versions.filter((one) => one['parent'] === parent).length),
            insertOne: (version: Document): Promise<number> =>
              Promise.resolve(stored.versions.push(version)),
          },
        },
      },
    },
    config: {
      collections: [
        { slug: 'story-events', fields: [{ name: 'title', type: 'text', localized: true }] },
      ],
    },
    logger: { info: jest.fn() },
  };
  await migrateStoryPublishing(payload as unknown as BasePayload);
  return stored;
};

describe('migrateStoryPublishing', () => {
  it('publishes German, and a translation only where there is one', async () => {
    const { events, versions } = await migrate([
      { _id: 'a', title: { de: 'Der Brunnen', fr: 'Le puits', en: ' ' } },
    ]);

    const published = {
      title: { de: 'Der Brunnen', fr: 'Le puits', en: ' ' },
      _status: 'published',
      _localized_status: {
        de: { published: true },
        fr: { published: true },
        en: { published: false },
      },
    };
    expect(events).toEqual([expect.objectContaining(published)]);
    // the admin panel lists the versions, so an entry without one would be gone from there
    expect(versions).toEqual([
      expect.objectContaining({
        parent: 'a',
        latest: true,
        version: expect.objectContaining(published) as unknown,
      }),
    ]);
  });

  it('leaves a draft unpublished', async () => {
    const draft = { _id: 'a', title: { de: 'Der Brunnen' }, _status: 'draft' };
    await expect(migrate([draft])).resolves.toEqual({ events: [draft], versions: [] });
  });

  it('writes no second version when an earlier run stopped half way', async () => {
    const version = { parent: 'a', latest: true };
    const { events, versions } = await migrate([{ _id: 'a', title: { de: 'Brunnen' } }], [version]);
    expect(versions).toEqual([version]);
    expect(events[0]).toMatchObject({ _status: 'published' });
  });
});
