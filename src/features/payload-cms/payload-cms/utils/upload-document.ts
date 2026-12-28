import type { StartedDocumentUpload } from '@/features/payload-cms/payload-cms/endpoints/document-upload-endpoints';

const ENDPOINT = '/api/documents/direct-upload';

/** Two at a time keep the line busy while one waits for its answer, without starving each other. */
const PARALLEL_PARTS = 2;

/** The waits before trying again: a Wi-Fi that drops out is mostly back within a minute or two. */
const RETRY_DELAYS_MS = [1000, 3000, 10_000, 30_000, 60_000];

/** The server refused the file and says why, in the language of the admin panel. */
export class UploadRefusedError extends Error {}

const wait = (milliseconds: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, milliseconds);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason as Error);
      },
      { once: true },
    );
  });

/** Sends a request again while the network or the server fails, but not when it is refused. */
const fetchWithRetry = async (
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<void> => {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { ...init, signal }).catch((error: unknown) => {
      if (signal.aborted) throw error;
    });
    if (response?.ok === true) return;
    const delay = RETRY_DELAYS_MS[attempt];
    // a 499 is Traefik giving up on a part that took too long
    const isRefused = response !== undefined && response.status < 499;
    if (isRefused || delay === undefined) {
      throw new Error(`Upload failed with status ${String(response?.status ?? 'none')}`);
    }
    await wait(delay, signal);
  }
};

const postJson = (body: unknown): RequestInit => ({
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const startUpload = async (file: File, signal: AbortSignal): Promise<StartedDocumentUpload> => {
  const response = await fetch(ENDPOINT, {
    ...postJson({ filename: file.name, mimeType: file.type, size: file.size }),
    signal,
  });
  if (response.ok) return (await response.json()) as StartedDocumentUpload;
  const answer = (await response.json().catch(() => {})) as
    { errors?: { message?: string }[] } | undefined;
  throw new UploadRefusedError(answer?.errors?.[0]?.message);
};

/**
 * Sends a document in parts straight into the bucket. The parts keep each request short enough
 * for the reverse proxy, and a dropped connection costs one part instead of the whole file.
 *
 * @param file - the picked file
 * @param options - what to call with the share that has arrived, and the signal that cancels
 * @returns the receipt to save the document with, and the name the file is stored under
 */
export const uploadDocument = async (
  file: File,
  { onProgress, signal }: { onProgress: (share: number) => void; signal: AbortSignal },
): Promise<{ signedReceipt: string; filename: string }> => {
  const { signedReceipt, filename, partBytes, partUrls } = await startUpload(file, signal);
  const failure = new AbortController();
  const anySignal = AbortSignal.any([signal, failure.signal]);

  let nextPart = 0;
  let sentBytes = 0;
  const sendParts = async (): Promise<void> => {
    for (let index = nextPart++; index < partUrls.length; index = nextPart++) {
      const part = file.slice(index * partBytes, (index + 1) * partBytes);
      await fetchWithRetry(partUrls[index] ?? '', { method: 'PUT', body: part }, anySignal);
      sentBytes += part.size;
      onProgress(sentBytes / file.size);
    }
  };

  try {
    await Promise.all(Array.from({ length: PARALLEL_PARTS }, sendParts));
    await fetchWithRetry(`${ENDPOINT}/finish`, postJson({ signedReceipt }), signal);
  } catch (error) {
    failure.abort(error);
    // best effort, the server drops what is left over a day later
    fetch(`${ENDPOINT}/abort`, postJson({ signedReceipt })).catch(() => {});
    throw error;
  }
  return { signedReceipt, filename };
};
