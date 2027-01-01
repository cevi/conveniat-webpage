import type { SerwistPlugin } from 'serwist';

const COLON = 0x3a;
const COMMA = 0x2c;
const NEWLINE = 0x0a;
const ERROR_TAG = 0x45; // E

/** Tags of the rows that state their length in bytes: long text and binary data. */
const LENGTH_PREFIXED_TAGS = new Set([...'TAOobUSsLlGgMmV'].map((tag) => tag.codePointAt(0)));

/**
 * The digests of the errors in Flight data, the format React sends a rendered page in.
 *
 * It is read row by row. A row is `<id>:<tag><json>` and a line break, except for long text, which
 * is `<id>:T<length>,<text>` with the text as the editor wrote it. Only the length tells where that
 * text ends, so a search for the pattern of an error could find it in the content of a page.
 */
function errorDigests(flight: Uint8Array): string[] {
  const decoder = new TextDecoder();
  const digests: string[] = [];
  let position = 0;
  while (position < flight.length) {
    const colon = flight.indexOf(COLON, position);
    if (colon === -1) break;
    const tag = flight[colon + 1];
    if (LENGTH_PREFIXED_TAGS.has(tag)) {
      const comma = flight.indexOf(COMMA, colon);
      const length = Number.parseInt(decoder.decode(flight.subarray(colon + 2, comma)), 16);
      if (comma === -1 || Number.isNaN(length)) break;
      position = comma + 1 + length;
      continue;
    }
    const lineBreak = flight.indexOf(NEWLINE, colon);
    const end = lineBreak === -1 ? flight.length : lineBreak;
    if (tag === ERROR_TAG) {
      const error = JSON.parse(decoder.decode(flight.subarray(colon + 2, end))) as {
        digest?: string;
      };
      digests.push(error.digest ?? '');
    }
    position = end + 1;
  }
  return digests;
}

/** The Flight data Next.js puts into a document, in scripts that can end in the middle of a row. */
async function flightOfDocument(html: string): Promise<Uint8Array> {
  const parts: BlobPart[] = [];
  for (const [, chunk] of html.matchAll(/self\.__next_f\.push\((\[.*?\])\)<\/script>/gs)) {
    const [kind, data] = JSON.parse(chunk ?? '') as [number, string];
    if (kind === 1) parts.push(data);
    // bytes that are no text, as base64
    if (kind === 3) parts.push(Uint8Array.from(atob(data), (char) => char.codePointAt(0) ?? 0));
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

/**
 * Whether a part of a page, or of its RSC payload, failed to render on the server.
 *
 * The status does not tell: the shell of a page goes out with a 200 before the rest is rendered.
 * An error after that arrives as a row in the Flight data, with a digest in place of its message.
 * `redirect()` and `notFound()` travel the same way, but are what the server meant to answer; their
 * digests start with `NEXT_`. The homepage in French is such a page.
 *
 * Data in a format this does not know counts as rendered: a page too many in the cache is better
 * than none at all.
 *
 * @param response read from a clone, so its own body is still there afterwards
 */
export async function isFailedRender(response: Response): Promise<boolean> {
  const contentType = response.headers.get('content-type') ?? '';
  const isDocument = contentType.includes('text/html');
  if (!isDocument && !contentType.includes('text/x-component')) return false;

  // outside the `try`: a body that breaks off is not a page to keep either
  const body = await response.clone().arrayBuffer();
  try {
    const flight = isDocument
      ? await flightOfDocument(new TextDecoder().decode(body))
      : new Uint8Array(body);
    return errorDigests(flight).some((digest) => !digest.startsWith('NEXT_'));
  } catch (error) {
    console.warn('[SW] Could not read the Flight data of a page', error);
    return false;
  }
}

/** Keeps a page that failed to render from replacing the saved copy. */
export const failedRenderPlugin: SerwistPlugin = {
  cacheWillUpdate: async ({ request, response }) => {
    if (!(await isFailedRender(response))) return response;
    console.warn(`[SW] Not saving ${request.url}, it failed to render on the server`);
    return;
  },
};
