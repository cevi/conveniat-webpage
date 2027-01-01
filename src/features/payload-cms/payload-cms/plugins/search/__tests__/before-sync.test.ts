import { beforeSyncWithSearch } from '@/features/payload-cms/payload-cms/plugins/search/before-sync';

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

const TRASHED_PAGE = {
  id: 'page-1',
  deletedAt: '2027-01-01T00:00:00.000Z',
  content: { pageTitle: 'Anreise', mainContent: [], releaseDate: '2026-12-01T00:00:00.000Z' },
};

/** Like Payload, finds a page in the trash only when asked for the trash. */
const findByID = jest.fn(({ trash }: { trash?: boolean }) =>
  trash === true ? Promise.resolve(TRASHED_PAGE) : Promise.reject(new Error('Not Found')),
);

describe('beforeSyncWithSearch', () => {
  it('does not fail the save that moves a page to the trash', async () => {
    const payload = {
      findByID,
      collections: { 'generic-page': { config: { flattenedFields: [] } } },
    };

    await expect(
      beforeSyncWithSearch({
        collectionSlug: 'generic-page',
        originalDoc: TRASHED_PAGE,
        payload,
        req: { context: {}, payload },
        searchDoc: { doc: { relationTo: 'generic-page', value: 'page-1' }, title: '' },
      } as unknown as Parameters<typeof beforeSyncWithSearch>[0]),
    ).resolves.toMatchObject({ search_title: 'Anreise' });
  });
});
