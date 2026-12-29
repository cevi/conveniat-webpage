import { takeConceptUploads } from '@/features/concepts/api/concept-uploads';
import {
  createInMemoryPayload,
  DuplicateKeyError,
} from '@/features/concepts/test-support/in-memory-payload';
import type { GetObjectCommand } from '@aws-sdk/client-s3';
import { DeleteObjectCommand, ListObjectsV2Command, NoSuchKey } from '@aws-sdk/client-s3';
import type { BasePayload, TypedUser } from 'payload';

const store = createInMemoryPayload();
const files = new Set<string>();
const user = { id: 'admin' } as unknown as TypedUser;

const mockSend = (command: unknown): unknown => {
  if (command instanceof ListObjectsV2Command) {
    const { Prefix = '' } = command.input;
    const found = [...files].filter((file) => file.startsWith(Prefix));
    return { Contents: found.map((Key) => ({ Key, Size: 3 })) };
  }
  const { Key = '' } = (command as GetObjectCommand).input;
  if (command instanceof DeleteObjectCommand) return files.delete(Key);
  if (!files.has(Key)) throw new NoSuchKey({ message: 'gone', $metadata: {} });
  return { Body: { transformToByteArray: () => Promise.resolve(new Uint8Array(3)) } };
};

jest.mock('payload', () => ({
  get ValidationError(): unknown {
    return DuplicateKeyError;
  },
}));
jest.mock('@/lib/s3', () => ({
  S3_BUCKET_NAME: 'bucket',
  s3Client: { send: (command: unknown): unknown => Promise.resolve(command).then(mockSend) },
}));
jest.mock('@/lib/presigned-urls', () => ({}));
jest.mock('@/features/concepts/api/convert-picture', () => ({
  readPictureFormat: (): unknown => Promise.resolve('png'),
}));
jest.mock('@/utils/server-logger', () => ({ createLogger: (): unknown => ({ warn: jest.fn() }) }));

/** Payload with the unique name of a picture on its page, which a hook of the collection sets. */
const payload = {
  find: store.payload.find,
  create: ({ data }: { data: { page: string; key: string } }): unknown => {
    const isTaken = store.rows('concept-images').some(({ key }) => key === data.key);
    if (isTaken) throw new DuplicateKeyError();
    return store.add('concept-images', data);
  },
} as unknown as BasePayload;

const take = (): Promise<unknown[]> => takeConceptUploads(payload, user, 'page', ['a', 'b']);

beforeEach(() => {
  store.clear();
  files.clear();
  files.add('temp/concepts/page/a/1.png');
  files.add('temp/concepts/page/b/1.png');
});

describe('taking over the uploads of a concept page', () => {
  it('takes every picture once when two calls are at the same uploads', async () => {
    await expect(Promise.all([take(), take()])).resolves.toEqual([[], []]);
    expect(store.rows('concept-images').map(({ key }) => key)).toEqual(['a', 'b']);
    expect(files.size).toBe(0);
  });

  it('leaves a picture that another call took between finding and reading it', async () => {
    const first = take();
    files.clear();
    await expect(first).resolves.toEqual([]);
    expect(store.rows('concept-images')).toHaveLength(0);
  });

  it('fails when a picture cannot be stored for another reason', async () => {
    const broken = {
      ...payload,
      create: () => Promise.reject(new DuplicateKeyError('invalid')),
    } as unknown as BasePayload;
    await expect(takeConceptUploads(broken, user, 'page', ['a'])).rejects.toThrow('invalid');
    expect(files.size).toBe(2);
  });
});
