import { environmentVariables } from '@/config/environment-variables';
import { createGuestToken } from '@/features/concepts/api/guest-token';
import {
  CONCEPT_PATH,
  GUEST_TOKEN_PREFIX,
  MAX_GUEST_LINK_DAYS,
} from '@/features/concepts/constants';
import { canEditConcepts } from '@/features/concepts/payload-cms/concept-access';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import type { NewAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  auditActorOf,
  withAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import type { ConceptGuestLink } from '@/features/payload-cms/payload-types';
import type { PayloadHandler, PayloadRequest } from 'payload';
import { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Why a guest link was not made or revoked, which the browser puts into words. */
export type GuestLinkRefusal = 'forbidden' | 'invalid' | 'unknownPage' | 'badExpiry';

/** A guest link as the admin panel lists it. Its secret is gone after it was shown once. */
export interface GuestLinkSummary {
  id: string;
  label: string;
  expiresAt: string;
  showAnswers: boolean;
  createdAt: string;
  revokedAt: string | undefined;
  lastUsedAt: string | undefined;
}

const refuse = (reason: GuestLinkRefusal, status: number): Response =>
  Response.json({ reason }, { status });

/** The login cookie alone does not tell: a browser also sends it for a page of another subdomain. */
const isFromThisSite = (request: PayloadRequest): boolean =>
  request.headers.get('origin') === new URL(environmentVariables.APP_HOST_URL).origin;

const pageIdSchema = z.string().regex(/^[0-9a-f]{24}$/);

const createSchema = z.object({
  label: z.string().trim().min(1).max(120),
  expiresAt: z.iso.datetime(),
  showAnswers: z.boolean(),
});

const toSummary = (link: ConceptGuestLink): GuestLinkSummary => ({
  id: link.id,
  label: link.label,
  expiresAt: link.expiresAt,
  showAnswers: link.showAnswers,
  createdAt: link.createdAt,
  revokedAt: link.revokedAt ?? undefined,
  lastUsedAt: link.lastUsedAt ?? undefined,
});

/** The entry of the audit log about a link: the ids of the link and its page, nothing else. */
const auditedLink = (
  request: PayloadRequest,
  action: 'guest-link-created' | 'guest-link-revoked',
  linkOrPage: { linkId?: string; pageId: string },
): NewAuditEvent => ({
  ...auditActorOf(request),
  area: 'access',
  action,
  entity: 'collections/concept-guest-links',
  ...(linkOrPage.linkId === undefined ? {} : { targetId: linkOrPage.linkId }),
  details: { ids: [linkOrPage.pageId] },
});

/** `GET /api/concept-guest-links/page/:pageId`: the links of a page, the newest first. */
export const listGuestLinksHandler: PayloadHandler = async (request) => {
  if (!canEditConcepts({ req: request })) return refuse('forbidden', 403);
  const pageId = pageIdSchema.safeParse(request.routeParams?.['pageId']);
  if (!pageId.success) return refuse('invalid', 400);
  const { docs } = await request.payload.find({
    collection: 'concept-guest-links',
    where: { page: { equals: pageId.data } },
    depth: 0,
    pagination: false,
    sort: '-createdAt',
  });
  return Response.json({ links: docs.map((link) => toSummary(link)) });
};

/** `POST /api/concept-guest-links/page/:pageId`: makes a link and answers with it, this once. */
export const createGuestLinkHandler: PayloadHandler = async (request) => {
  const { payload, user } = request;
  if (!canEditConcepts({ req: request }) || !user) return refuse('forbidden', 403);
  if (!isFromThisSite(request)) return refuse('forbidden', 403);
  const pageId = pageIdSchema.safeParse(request.routeParams?.['pageId']);
  const body: unknown = await request.json?.().catch(() => {});
  const input = createSchema.safeParse(body);
  if (!pageId.success || !input.success) return refuse('invalid', 400);

  const { label, expiresAt, showAnswers } = input.data;
  const lifetime = new Date(expiresAt).getTime() - Date.now();
  if (lifetime <= 0 || lifetime > MAX_GUEST_LINK_DAYS * DAY_MS) return refuse('badExpiry', 400);

  const { docs } = await payload.find({
    collection: 'concept-pages',
    where: { id: { equals: pageId.data } },
    depth: 0,
    limit: 1,
    select: { slug: true },
  });
  const slug = docs[0]?.slug;
  if (typeof slug !== 'string') return refuse('unknownPage', 404);

  const { token, tokenHash } = createGuestToken();
  const link = await withAuditEvent(
    auditedLink(request, 'guest-link-created', { pageId: pageId.data }),
    () =>
      payload.create({
        collection: 'concept-guest-links',
        depth: 0,
        data: {
          page: pageId.data,
          label,
          tokenHash,
          expiresAt,
          showAnswers,
          createdBy: String(user.id),
        },
      }),
  );
  const url = `${environmentVariables.APP_HOST_URL}${CONCEPT_PATH}/${slug}${GUEST_TOKEN_PREFIX}${token}`;
  return Response.json(
    { link: toSummary(link), url },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
};

/** `POST /api/concept-guest-links/revoke/:id`: ends a link at once. What was written stays. */
export const revokeGuestLinkHandler: PayloadHandler = async (request) => {
  const { payload } = request;
  if (!canEditConcepts({ req: request })) return refuse('forbidden', 403);
  if (!isFromThisSite(request)) return refuse('forbidden', 403);
  const id = pageIdSchema.safeParse(request.routeParams?.['id']);
  if (!id.success) return refuse('invalid', 400);

  const { docs } = await payload.find({
    collection: 'concept-guest-links',
    where: { id: { equals: id.data } },
    depth: 0,
    limit: 1,
  });
  const [link] = docs;
  if (link === undefined) return refuse('invalid', 404);
  // somebody else revoked it first, which leaves nothing to do
  if (typeof link.revokedAt === 'string') return Response.json({ link: toSummary(link) });

  const revoked = await withAuditEvent(
    auditedLink(request, 'guest-link-revoked', {
      linkId: link.id,
      pageId: relationId(link.page),
    }),
    () =>
      payload.update({
        collection: 'concept-guest-links',
        id: link.id,
        depth: 0,
        data: { revokedAt: new Date().toISOString() },
      }),
  );
  return Response.json({ link: toSummary(revoked) });
};
