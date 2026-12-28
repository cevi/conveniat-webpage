import { readConceptRequest } from '@/features/concepts/api/concept-request';
import { exportConceptPdf } from '@/features/concepts/api/export-concept';
import { isWithinRateLimit } from '@/trpc/middleware/rate-limit';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
import { createLogger } from '@/utils/server-logger';
import type { NextRequest } from 'next/server';

const logger = createLogger('api:concept-pdf');

const answer = (status: number): Response =>
  new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });

/**
 * The published version of a concept page as a PDF, `?answers=false` without the answers, for
 * whoever may see the page. It holds what that person sees on the page and nothing more.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  const { payload, access } = await readConceptRequest(slug);
  if (access === undefined) return answer(404);

  // drawing one takes a second of the server
  const { page, viewer } = access;
  const caller = viewer.kind === 'user' ? viewer.userId : viewer.linkId;
  const limit = { name: 'concept.pdf', limit: 10, windowMs: 60_000 };
  if (!(await isWithinRateLimit(limit, caller))) return answer(429);

  const { data, filename } = await exportConceptPdf(payload, page, {
    viewer,
    withAnswers: request.nextUrl.searchParams.get('answers') !== 'false',
    locale: await getLocaleFromCookies(),
  });
  logger.info('Exported a concept page as a PDF', { 'concept_page.id': page.id });
  return new Response(new Uint8Array(data), {
    headers: {
      'Content-Type': 'application/pdf',
      // the address of a page holds letters, digits and hyphens only
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
