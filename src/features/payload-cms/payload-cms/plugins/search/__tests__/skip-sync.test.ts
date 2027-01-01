import { skipSyncOfDraftsAndRestrictedDocuments } from '@/features/payload-cms/payload-cms/plugins/search/skip-sync';
import { rememberDraftSave } from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import type { PayloadRequest } from 'payload';

interface PermissionFixture {
  special_permissions: { public: boolean; logged_in: boolean };
  permissions: { group_id: number; note: string }[];
}

const PERMISSIONS: Record<string, PermissionFixture> = {
  public: { special_permissions: { public: true, logged_in: false }, permissions: [] },
  loggedIn: { special_permissions: { public: false, logged_in: true }, permissions: [] },
  group: {
    special_permissions: { public: false, logged_in: false },
    permissions: [{ group_id: 42, note: '' }],
  },
};

const buildRequest = (
  findByID: jest.Mock = jest.fn(({ id }: { id: string }) => Promise.resolve(PERMISSIONS[id])),
): { request: PayloadRequest; deleteFromIndex: jest.Mock; logError: jest.Mock } => {
  const deleteFromIndex = jest.fn(() => Promise.resolve({ docs: [] }));
  const logError = jest.fn();
  const request = {
    context: {},
    payload: { findByID, delete: deleteFromIndex, logger: { error: logError } },
  } as unknown as PayloadRequest;
  return { request, deleteFromIndex, logError };
};

const skip = async (permissions: unknown, request: PayloadRequest): Promise<boolean> =>
  await skipSyncOfDraftsAndRestrictedDocuments({
    collectionSlug: 'generic-page',
    doc: { id: 'page-1', content: { permissions } },
    locale: 'de',
    req: request,
  });

const skipWithStatus = async (
  status: 'draft' | 'published',
  permissions: string,
  { isDraftSave }: { isDraftSave: boolean },
): Promise<{ skipped: boolean; findByID: jest.Mock; deleteFromIndex: jest.Mock }> => {
  const findByID = jest.fn(({ id }: { id: string }) => Promise.resolve(PERMISSIONS[id]));
  const { request, deleteFromIndex } = buildRequest(findByID);
  await rememberDraftSave({
    args: { draft: isDraftSave, data: { _status: 'draft' } },
    operation: 'update',
    req: request,
  } as unknown as Parameters<typeof rememberDraftSave>[0]);
  const skipped = await skipSyncOfDraftsAndRestrictedDocuments({
    collectionSlug: 'generic-page',
    doc: { id: 'page-1', _status: status, content: { permissions } },
    locale: 'de',
    req: request,
  });
  return { skipped, findByID, deleteFromIndex };
};

describe('skipSyncOfDraftsAndRestrictedDocuments', () => {
  it.each([
    ['without a permission', undefined],
    ['with a public permission id', 'public'],
    ['with a populated public permission', PERMISSIONS['public']],
  ])('indexes a page %s', async (_, permissions) => {
    const { request, deleteFromIndex } = buildRequest();

    expect(await skip(permissions, request)).toBe(false);
    expect(deleteFromIndex).not.toHaveBeenCalled();
  });

  it.each([
    ['that requires a login', 'loggedIn'],
    ['that is limited to a Cevi.DB group', 'group'],
    ['with a populated group permission', PERMISSIONS['group']],
    ['whose permission no longer exists', 'trashed'],
  ])('skips a page %s and removes its index entry', async (_, permissions) => {
    const { request, deleteFromIndex } = buildRequest();

    expect(await skip(permissions, request)).toBe(true);
    expect(deleteFromIndex).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'search-collection',
        where: {
          and: [
            { 'doc.relationTo': { equals: 'generic-page' } },
            { 'doc.value': { equals: 'page-1' } },
          ],
        },
      }),
    );
  });

  it('skips a page when the permission cannot be loaded', async () => {
    const { request, logError } = buildRequest(
      jest.fn(() => Promise.reject(new Error('database is down'))),
    );

    expect(await skip('public', request)).toBe(true);
    expect(logError).toHaveBeenCalledTimes(1);
  });

  it('reads the permission a document keeps beside its file, not in a content group', async () => {
    const { request } = buildRequest();
    const skipDocument = async (permissions: string): Promise<boolean> =>
      await skipSyncOfDraftsAndRestrictedDocuments({
        collectionSlug: 'documents',
        doc: { id: 'document-1', permissions },
        locale: 'de',
        req: request,
      });

    expect(await skipDocument('public')).toBe(false);
    expect(await skipDocument('group')).toBe(true);
  });

  describe('with a draft', () => {
    it.each(['public', 'group'])(
      'leaves the entry of the published page alone when the draft is %s',
      async (permissions) => {
        const { skipped, findByID, deleteFromIndex } = await skipWithStatus('draft', permissions, {
          isDraftSave: true,
        });

        expect(skipped).toBe(true);
        expect(findByID).not.toHaveBeenCalled();
        expect(deleteFromIndex).not.toHaveBeenCalled();
      },
    );

    it('syncs a page that is unpublished, so the plugin removes its entry', async () => {
      const { skipped } = await skipWithStatus('draft', 'public', { isDraftSave: false });
      expect(skipped).toBe(false);
    });

    it('syncs a published page although its save stored a draft of another document', async () => {
      const { skipped } = await skipWithStatus('published', 'public', { isDraftSave: true });
      expect(skipped).toBe(false);
    });
  });
});
