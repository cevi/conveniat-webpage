/** @jest-environment ./jest.payload-environment.ts */

// `buildSecureConfig` gets the real Payload too, see `jest.payload-environment.ts`
jest.mock('payload', () => (globalThis as unknown as { realPayload: unknown }).realPayload);
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

import { buildSecureConfig } from '@/features/payload-cms/payload-cms/access-rules/build-secure-config';
import type {
  BaseDatabaseAdapter,
  CollectionConfig,
  Config,
  SanitizedConfig,
  UploadConfig,
  Where,
} from 'payload';
import { buildConfig, handleEndpoints } from 'payload';

type StorageHandler = NonNullable<UploadConfig['handlers']>[number];
type StoredDocument = Record<string, unknown>;

/** The one bucket all collections below keep their files in. */
const storage = new Map([
  ['own.png', 'bytes of own.png'],
  ['own-tiny.webp', 'bytes of own-tiny.webp'],
  ['private.pdf', 'bytes of private.pdf'],
  ['published.pdf', 'bytes of published.pdf'],
  ['reuploaded.pdf', 'bytes of reuploaded.pdf'],
]);

const sharedStorageHandler = jest.fn<ReturnType<StorageHandler>, Parameters<StorageHandler>>(
  (_request, { params }) => {
    const bytes = storage.get(params.filename);
    return new Response(bytes ?? '', { status: bytes === undefined ? 404 : 200 });
  },
);

const documents: Record<string, StoredDocument[]> = {
  images: [{ id: 'image', filename: 'own.png', sizes: { tiny: { filename: 'own-tiny.webp' } } }],
  'private-files': [{ id: 'private', filename: 'private.pdf' }],
  'draft-files': [{ id: 'draft', filename: 'published.pdf' }],
};

/** The latest version of each document: `published.pdf` was replaced on a draft. */
const latestVersions: Record<string, StoredDocument[]> = {
  'draft-files': [{ id: 'draft', filename: 'reuploaded.pdf' }],
};

const valueAt = (document: unknown, path: string): unknown => {
  let value = document;
  for (const key of path.split('.')) value = (value as StoredDocument | undefined)?.[key];
  return value;
};

/** Evaluates the operators a file lookup uses: `and`, `or` and `equals`. */
const matches = (document: StoredDocument, where: Where): boolean =>
  Object.entries(where).every(([key, condition]) => {
    if (key === 'and') return (condition as Where[]).every((part) => matches(document, part));
    if (key === 'or') return (condition as Where[]).some((part) => matches(document, part));
    return valueAt(document, key) === (condition as { equals: unknown }).equals;
  });

interface Lookup {
  collection: string;
  where?: Where;
}

const inMemoryDatabase = {
  findOne: ({ collection, where = {} }: Lookup): Promise<StoredDocument | undefined> =>
    Promise.resolve(documents[collection]?.find((document) => matches(document, where))),
  queryDrafts: ({ collection, where = {} }: Lookup): Promise<{ docs: StoredDocument[] }> =>
    Promise.resolve({
      docs: (latestVersions[collection] ?? []).filter((version) => matches({ version }, where)),
    }),
};

const uploadCollection = (
  slug: string,
  isPublic: boolean,
  options: { upload?: UploadConfig; versions?: CollectionConfig['versions'] } = {},
): CollectionConfig => ({
  slug,
  access: { read: () => isPublic },
  fields: [],
  upload: { ...options.upload, handlers: [sharedStorageHandler] },
  versions: options.versions ?? false,
});

const createConfig = (): Config => ({
  secret: 'only-for-this-test',
  telemetry: false,
  typescript: { autoGenerate: false },
  logger: { options: { level: 'silent' } },
  db: {
    allowIDOnCreate: false,
    defaultIDType: 'text',
    init: () => inMemoryDatabase as unknown as BaseDatabaseAdapter,
  },
  collections: [
    uploadCollection('images', true, {
      upload: { imageSizes: [{ name: 'tiny', width: 140, height: 140 }] },
    }),
    uploadCollection('private-files', false),
    uploadCollection('draft-files', true, { versions: { drafts: true } }),
  ],
});

/** Requests a file over Payload's REST API. */
const requestFile = (
  config: Promise<SanitizedConfig>,
  instance: string,
  path: string,
): Promise<Response> =>
  handleEndpoints({
    config,
    payloadInstanceCacheKey: instance,
    request: new Request(`http://localhost/api/${path}`),
  });

describe('files of upload collections that share one storage', () => {
  const secureConfig = buildSecureConfig(createConfig());
  const request = (path: string): Promise<Response> => requestFile(secureConfig, 'secure', path);

  beforeEach(() => sharedStorageHandler.mockClear());

  it.each(['images/file/private.pdf', 'draft-files/file/private.pdf'])(
    'refuses a file of another collection: %s',
    async (path) => {
      const response = await request(path);

      expect(response.status).toBe(403);
      expect(sharedStorageHandler).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['its own file', 'images', 'own.png', 'image'],
    ['a generated image size', 'images', 'own-tiny.webp', 'image'],
    ['a file that was replaced on a draft', 'draft-files', 'reuploaded.pdf', 'draft'],
  ])('serves %s', async (_, collection, filename, id) => {
    const response = await request(`${collection}/file/${filename}`);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(`bytes of ${filename}`);
    expect(sharedStorageHandler).toHaveBeenCalledTimes(1);
    expect(sharedStorageHandler.mock.calls[0]?.[1].doc).toMatchObject({ id });
  });

  // Without this, the refusals above could come from Payload or the fixtures alone
  it('depends on the secure config: plain Payload hands the bare filename to the storage', async () => {
    const plainConfig = buildConfig(createConfig());
    const response = await requestFile(plainConfig, 'plain', 'images/file/private.pdf');

    expect(response.status).toBe(200);
    expect(sharedStorageHandler).toHaveBeenCalledTimes(1);
    expect(sharedStorageHandler.mock.calls[0]?.[1].doc).toBeUndefined();
  });
});
