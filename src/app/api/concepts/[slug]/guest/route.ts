import { environmentVariables } from '@/config/environment-variables';
import { readConceptRequest } from '@/features/concepts/api/concept-request';
import { findPublishedConcept, findUsableGuestLink } from '@/features/concepts/api/concept-viewer';
import {
  createGuestCookie,
  guestCookieName,
  parseGuestCookie,
} from '@/features/concepts/api/guest-token';
import { cookies } from 'next/headers';
import { z } from 'zod';

const bodySchema = z.object({ token: z.string().max(100) });

const answer = (status: number): Response =>
  new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });

/**
 * Swaps the secret of a guest link for a cookie scripts cannot read, so that it stands in no
 * address, history or log. The cookie holds the secret itself: every request looks its link up
 * again, which is what makes revoking it work at once.
 *
 * Answers 201 with a new cookie, 204 when there is nothing to change and 404 for a link that does
 * not work, whatever the reason.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  if (!environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES) return answer(404);
  if (request.headers.get('origin') !== new URL(environmentVariables.APP_HOST_URL).origin) {
    return answer(403);
  }
  const body = bodySchema.safeParse(await request.json().catch(() => {}));
  if (!body.success) return answer(404);

  const { slug } = await params;
  const { payload, access } = await readConceptRequest(slug);
  // somebody of the Ressort stays who they are
  if (access?.viewer.kind === 'user') return answer(204);

  const { token } = body.data;
  const page = await findPublishedConcept(payload, slug);
  const link = page === undefined ? undefined : await findUsableGuestLink(payload, page.id, token);
  if (page === undefined || link === undefined) return answer(404);

  const cookieStore = await cookies();
  const name = guestCookieName(page.id);
  const current = parseGuestCookie(cookieStore.get(name)?.value);
  // opening the link again keeps the guest's own entries theirs
  if (current?.token === token) return answer(204);
  cookieStore.set(name, createGuestCookie(token), {
    httpOnly: true,
    sameSite: 'lax',
    secure: environmentVariables.APP_HOST_URL.startsWith('https:'),
    path: '/',
    expires: new Date(link.expiresAt),
  });
  return answer(201);
}
