jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
  },
}));
jest.mock('@payloadcms/plugin-import-export', () => ({ importExportPlugin: jest.fn() }));

import { canOpenStoredFile } from '@/features/payload-cms/payload-cms/plugins/import-export-plugin-configuration';

const accessOf = (groupId: number): unknown =>
  canOpenStoredFile({ req: { user: { id: 'me', groups: [{ id: groupId }] } } as never });

it('opens a stored file of users to the full admins alone', () => {
  expect(accessOf(541)).toBe(true);
  expect(accessOf(105)).toEqual({ collectionSlug: { not_equals: 'users' } });
  expect(accessOf(106)).toBe(false);
});
