/**
 * @jest-environment jsdom
 */
import type { UserUploadResult } from '@/features/payload-cms/hooks/use-user-upload';
import { useUserUpload } from '@/features/payload-cms/hooks/use-user-upload';
import { uploadErrorTexts } from '@/features/payload-cms/upload-error-texts';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { act, renderHook } from '@testing-library/react';

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const tooBusy = (): Error => testTrpcError('TOO_MANY_REQUESTS', { reason: 'tooBusy' });
const TERMS = { locale: 'de', version: 'v1' } as const;
const photos = ['zelt.jpg', 'feuer.jpg', 'see.jpg'].map(
  (name) => new File([name], name, { type: 'image/jpeg' }),
);

const put = jest.fn(() => Promise.resolve({ ok: true }));
let complete: jest.Mock<unknown, [unknown]>;
let trpc: TestTrpc;

/** Uploads all photos at once, as the upload page does. */
const setup = (): (() => Promise<UserUploadResult[]>) => {
  let keys = 0;
  trpc = createTestTrpc({
    'upload.createUploadUrl': () => ({ url: 'http://storage.example.test', key: `key-${++keys}` }),
    'upload.completeUserUpload': (input) => complete(input),
  });
  const { result } = renderHook(() => useUserUpload(), { wrapper: trpc.wrapper });
  return () =>
    act(() =>
      Promise.all(photos.map((photo) => result.current.uploadImage(photo, 'Lager', TERMS))),
    );
};
const completions = (): number =>
  trpc.calls.filter(({ path }) => path === 'upload.completeUserUpload').length;

beforeEach(() => {
  put.mockClear();
  globalThis.fetch = put as unknown as typeof fetch;
  complete = jest.fn<unknown, [unknown]>(() => ({ success: true }));
});

it('has the server take in one image of a batch at a time', async () => {
  let running = 0;
  let mostAtOnce = 0;
  complete.mockImplementation(async () => {
    mostAtOnce = Math.max(mostAtOnce, ++running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    running--;
    return { success: true };
  });

  const results = await setup()();

  expect(results.map(({ error }) => error)).toEqual([false, false, false]);
  expect(mostAtOnce).toBe(1);
});

it('asks a busy server again by itself, without telling the user', async () => {
  complete.mockImplementationOnce(() => {
    throw tooBusy();
  });

  const results = await setup()();

  expect(results.map(({ error }) => error)).toEqual([false, false, false]);
  expect(put).toHaveBeenCalledTimes(3);
});

it('completes what a busy server refused later, without uploading the photos again', async () => {
  let isBusy = true;
  complete.mockReturnValueOnce({ success: true }).mockImplementation(() => {
    if (isBusy) throw tooBusy();
    return { success: true };
  });
  const upload = setup();

  const first = await upload();

  // four attempts for the second, none for the third: it would only wait in the same queue
  expect(completions()).toBe(5);
  expect(first.map(({ error }) => error)).toEqual([false, true, true]);
  expect(first[2]).toEqual({
    error: true,
    message: uploadErrorTexts.tooBusy.de,
    isRetryable: true,
  });
  expect(put).toHaveBeenCalledTimes(3);

  isBusy = false;
  const second = await upload();

  expect(second.map(({ error }) => error)).toEqual([false, false, false]);
  // only the first photo, which was taken in before, is a new upload
  expect(put).toHaveBeenCalledTimes(4);
});

it('goes on with the batch after an image that was turned away itself', async () => {
  complete.mockImplementationOnce(() => {
    throw testTrpcError('CONFLICT');
  });

  const results = await setup()();

  expect(results.map(({ error }) => error)).toEqual([true, false, false]);
  expect(results[0]?.isRetryable).toBe(false);
});

it('hands a refusal of the image itself over in the page’s language, not in the server’s English', async () => {
  complete.mockImplementationOnce(() => {
    throw testTrpcError('CONFLICT', { reason: 'alreadyUploaded' });
  });

  const results = await setup()();

  expect(results[0]).toEqual({
    error: true,
    message: uploadErrorTexts.alreadyUploaded.de,
    isRetryable: false,
  });
});
