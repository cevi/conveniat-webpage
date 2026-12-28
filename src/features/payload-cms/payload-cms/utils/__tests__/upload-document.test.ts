import {
  uploadDocument,
  UploadRefusedError,
} from '@/features/payload-cms/payload-cms/utils/upload-document';

const START = '/api/documents/direct-upload';
const PART_BYTES = 4;

/** Answers like the server and the storage, and keeps what the storage received. */
const createServer = (
  answerPart: (url: string) => number | 'offline' = () => 200,
): { stored: Map<string, string>; calls: string[] } => {
  const stored = new Map<string, string>();
  const calls: string[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push(url);
    init.signal?.throwIfAborted();
    if (url === START) {
      const { size } = JSON.parse(init.body as string) as { size: number };
      return Response.json({
        signedReceipt: 'receipt',
        filename: 'lagerfilm-1.mp4',
        partBytes: PART_BYTES,
        partUrls: Array.from(
          { length: Math.ceil(size / PART_BYTES) },
          (_, index) => `part-${String(index)}`,
        ),
      });
    }
    if (url.startsWith(START)) return Response.json({});
    const status = answerPart(url);
    if (status === 'offline') throw new TypeError('Failed to fetch');
    if (status === 200) stored.set(url, await (init.body as Blob).text());
    return new Response(undefined, { status });
  }) as unknown as typeof fetch;
  return { stored, calls };
};

const file = new File(['0123456789'], 'lagerfilm.mp4', { type: 'video/mp4' });

const upload = (
  onProgress: (share: number) => void = () => {},
  signal: AbortSignal = new AbortController().signal,
): ReturnType<typeof uploadDocument> => uploadDocument(file, { onProgress, signal });

describe('uploadDocument', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] });
  });

  afterEach(() => {
    jest.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it('sends every byte once, finishes the upload and hands back the receipt', async () => {
    const { stored, calls } = createServer();
    const shares: number[] = [];

    await expect(upload((share) => shares.push(share))).resolves.toEqual({
      signedReceipt: 'receipt',
      filename: 'lagerfilm-1.mp4',
    });

    expect(stored).toEqual(
      new Map([
        ['part-0', '0123'],
        ['part-1', '4567'],
        ['part-2', '89'],
      ]),
    );
    expect(shares.at(-1)).toBe(1);
    expect(calls.at(-1)).toBe(`${START}/finish`);
  });

  it.each(['offline', 499, 502] as const)('sends a part again after %s', async (failure) => {
    let failures = 2;
    const { stored } = createServer((url) => (url === 'part-1' && failures-- > 0 ? failure : 200));

    const result = upload();
    await jest.advanceTimersByTimeAsync(10_000);

    await expect(result).resolves.toMatchObject({ signedReceipt: 'receipt' });
    expect(stored.get('part-1')).toBe('4567');
  });

  it('gives up at once when the storage refuses a part, and drops the upload', async () => {
    const { calls } = createServer(() => 403);

    await expect(upload()).rejects.toThrow('403');

    expect(calls).toContain(`${START}/abort`);
    expect(calls).not.toContain(`${START}/finish`);
  });

  it('stops waiting and drops the upload when it is cancelled', async () => {
    const { calls } = createServer(() => 'offline');
    const cancel = new AbortController();

    const result = upload(undefined, cancel.signal);
    const rejected = expect(result).rejects.toThrow();
    await jest.advanceTimersByTimeAsync(500);
    cancel.abort();
    await rejected;

    expect(calls).toContain(`${START}/abort`);
    expect(calls).not.toContain(`${START}/finish`);
  });

  it('says why the server refused the file', async () => {
    globalThis.fetch = (): Promise<Response> =>
      Promise.resolve(Response.json({ errors: [{ message: 'Zu gross' }] }, { status: 413 }));

    await expect(upload()).rejects.toEqual(new UploadRefusedError('Zu gross'));
  });
});
