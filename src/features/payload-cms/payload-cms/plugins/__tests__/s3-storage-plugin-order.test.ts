/**
 * @jest-environment ./jest.payload-environment.ts
 * @jest-environment-options {"packages": ["@payloadcms/plugin-import-export", "@payloadcms/storage-s3"]}
 */

// both plugins are the real ones, see `jest.payload-environment.ts`
function mockRealPackage(name: string): unknown {
  return (globalThis as unknown as { realPackages: Record<string, unknown> }).realPackages[name];
}
jest.mock('@payloadcms/plugin-import-export', () =>
  mockRealPackage('@payloadcms/plugin-import-export'),
);
jest.mock('@payloadcms/storage-s3', () => mockRealPackage('@payloadcms/storage-s3'));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { S3_BUCKET_NAME: 'shared', S3_HOST: 'http://localhost:9000' },
}));

import { importExportConfiguration } from '@/features/payload-cms/payload-cms/plugins/import-export-plugin-configuration';
import { s3StoragePlugins } from '@/features/payload-cms/payload-cms/plugins/s3-storage-plugin-configuration';
import type { Export, Import } from '@/features/payload-cms/payload-types';
import type { Config, Plugin, UploadConfig } from 'payload';

/**
 * The storage plugin adds `_objectKey` to the collections it wraps. The types are generated from
 * `payload.config.ts`, so `typecheck` refuses this line when the order there leaves one out.
 */
const STORAGE_FIELD: keyof Export & keyof Import = '_objectKey';

const uploadOf = async (
  plugins: Plugin[],
  slug: string,
): Promise<{ fields: unknown[]; upload: Partial<UploadConfig> }> => {
  let config = { collections: [] } as unknown as Config;
  for (const plugin of plugins) config = await plugin(config);

  const collection = config.collections?.find((candidate) => candidate.slug === slug);
  if (typeof collection?.upload !== 'object') throw new Error(`${slug} is no upload collection`);
  return { fields: collection.fields, upload: collection.upload };
};

describe.each(['imports', 'exports'])('files of %s', (slug) => {
  it('go to S3 when the import/export plugin runs before the storage plugins', async () => {
    const { fields, upload } = await uploadOf(
      [importExportConfiguration, ...s3StoragePlugins],
      slug,
    );

    expect(upload).toMatchObject({ adapter: 's3', disableLocalStorage: true });
    expect(upload.handlers).toEqual([expect.any(Function)]);
    expect(fields).toContainEqual(expect.objectContaining({ name: STORAGE_FIELD }));
  });

  it('stay on the local disk when it runs after them', async () => {
    const { upload } = await uploadOf([...s3StoragePlugins, importExportConfiguration], slug);

    expect(upload.adapter).toBeUndefined();
    expect(upload.disableLocalStorage).toBeUndefined();
    expect(upload.handlers).toBeUndefined();
  });
});
