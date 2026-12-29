jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('payload', () => ({ restoreVersionOperation: jest.fn() }));

import { StoryFiguresCollection } from '@/features/story/payload-cms/story-figures-collection';
import type { PayloadRequest } from 'payload';
import { restoreVersionOperation } from 'payload';

const restore = async (request: object): Promise<Response> => {
  const endpoints = StoryFiguresCollection.endpoints;
  const endpoint = (endpoints === false ? [] : (endpoints ?? [])).find(
    ({ method, path }) => method === 'post' && path === '/versions/:id',
  );
  if (endpoint === undefined) throw new Error('nothing answers the restore button');
  return endpoint.handler(request as PayloadRequest);
};

describe('restoring an old version of a figure', () => {
  // the restore button of the version page asks for a published one without `?draft=true`
  it('brings it back as a draft, by the rights of who asks', async () => {
    jest.mocked(restoreVersionOperation).mockResolvedValue({ id: 'f1' });
    const request = {
      payload: { collections: { 'story-figures': 'the figures' } },
      routeParams: { id: 'v1' },
      query: {},
      t: (key: string): string => key,
    };

    const response = await restore(request);

    expect(response.status).toBe(200);
    const operation = jest.mocked(restoreVersionOperation).mock.calls[0]?.[0];
    expect(operation).toMatchObject({ collection: 'the figures', id: 'v1', draft: true });
    expect(operation?.overrideAccess ?? false).toBe(false);
  });
});

/** What is stored of a figure after a save that found it like `previousDoc`. */
const storedAfter = async (
  deletedAt: string | null,
  wasDeletedAt: string | null,
): Promise<{ live: unknown; version: unknown }> => {
  const written: { live: unknown; version: unknown } = { live: undefined, version: undefined };
  const stored = {
    id: 'f1',
    name: { de: 'Müllerin' },
    _status: 'published',
    _localized_status: { de: { published: true }, fr: { published: true } },
  };
  const db = {
    findOne: (): Promise<unknown> => Promise.resolve(stored),
    updateOne: ({ data }: { data: unknown }): Promise<void> => {
      written.live = data;
      return Promise.resolve();
    },
    createVersion: ({ versionData }: { versionData: unknown }): Promise<void> => {
      written.version = versionData;
      return Promise.resolve();
    },
  };
  const hook = StoryFiguresCollection.hooks?.afterChange?.[0];
  await hook?.({
    collection: { slug: 'story-figures' },
    doc: { id: 'f1', deletedAt },
    previousDoc: { id: 'f1', deletedAt: wasDeletedAt },
    req: { payload: { db } },
  } as unknown as Parameters<NonNullable<typeof hook>>[0]);
  return written;
};

describe('a figure taken out of the trash', () => {
  const unpublished = {
    name: { de: 'Müllerin' },
    _localized_status: { de: { published: false }, fr: { published: false } },
  };

  it('is published in no language, live and in the version others are merged with', async () => {
    const { live, version } = await storedAfter(null, '2027-01-01T00:00:00.000Z');
    expect(live).toMatchObject(unpublished);
    expect(version).toMatchObject(unpublished);
  });

  it('leaves a figure alone that was never in it', async () => {
    await expect(storedAfter(null, null)).resolves.toEqual({
      live: undefined,
      version: undefined,
    });
  });
});
