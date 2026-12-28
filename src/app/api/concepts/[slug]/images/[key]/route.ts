import {
  findConceptPicture,
  pictureFilename,
  readPictureFile,
} from '@/features/concepts/api/concept-pictures';
import { readConceptRequest } from '@/features/concepts/api/concept-request';
import type { ConceptAccess } from '@/features/concepts/api/concept-viewer';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import { createLogger } from '@/utils/server-logger';
import type { NextRequest } from 'next/server';
import type { BasePayload } from 'payload';

const logger = createLogger('api:concept-images');

const notFound = (): Response =>
  new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } });

/**
 * Whether somebody sees a picture: the published text shows it, or it stood there when somebody
 * commented on it. A picture that is only in a draft is for full admins.
 */
const isVisible = async (
  payload: BasePayload,
  { page, viewer }: ConceptAccess,
  key: string,
): Promise<boolean> => {
  if (viewer.kind === 'user' && viewer.isFullAdmin) return true;
  if (parseConcept(page.topics).pictures.some((picture) => picture.key === key)) return true;
  if (viewer.kind === 'guest' && !viewer.seesOthers) return false;
  const { totalDocs } = await payload.count({
    collection: 'concept-items',
    where: {
      and: [{ page: { equals: page.id } }, { kind: { equals: 'pin' } }, { key: { equals: key } }],
    },
  });
  return totalDocs > 0;
};

/**
 * Streams a picture of a concept page to whoever may see the page, `?size=thumb` the small one.
 * The access is asked for every request, so a browser keeps a copy only to compare it.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; key: string }> },
): Promise<Response> {
  const { slug, key } = await params;
  const { payload, access } = await readConceptRequest(slug, { wantsDraft: true });
  if (access === undefined || !(await isVisible(payload, access, key))) return notFound();

  const image = await findConceptPicture(payload, access.page.id, key);
  const size = request.nextUrl.searchParams.get('size') === 'thumb' ? 'thumb' : 'page';
  const filename = image === undefined ? undefined : pictureFilename(image, size);
  if (filename === undefined) return notFound();

  // the name of a stored file is random and its content never changes
  const headers = { ETag: `"${filename}"`, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match')?.includes(headers.ETag) === true) {
    return new Response(null, { status: 304, headers });
  }
  try {
    const { body, contentType } = await readPictureFile(filename);
    return new Response(body, {
      headers: { ...headers, 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff' },
    });
  } catch (error: unknown) {
    logger.error('Could not read a picture of a concept page', {
      error,
      'concept_image.id': image?.id,
    });
    return notFound();
  }
}
