import { environmentVariables } from '@/config/environment-variables';
import {
  guestCookieName,
  hashSecret,
  isGuestToken,
  parseGuestCookie,
} from '@/features/concepts/api/guest-token';
import type { ConceptViewer } from '@/features/concepts/types';
import {
  hasAccessToThisUser,
  isRole,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { ConceptGuestLink, ConceptPage } from '@/features/payload-cms/payload-types';
import { createLogger } from '@/utils/server-logger';
import type { BasePayload } from 'payload';

const logger = createLogger('concepts');

/** A visit moves the "last used" date of a link at most this often. */
const LAST_USED_EVERY_MS = 60_000;

/** The part of a session or of a Payload user the rules of a page read. */
export interface ConceptUser {
  uuid: string;
  name: string;
  /** the groups the person acts with, see `admin-mode-groups.ts` */
  group_ids: number[];
  /** every group the person is in; where it is missing, `group_ids` */
  member_group_ids?: number[] | undefined;
}

export interface ConceptAccess {
  page: ConceptPage;
  viewer: ConceptViewer;
}

/**
 * Whether a person runs the concept pages: reads the drafts and every page. A full admin, with
 * the groups they act with, so in admin mode.
 */
export const isConceptAdmin = (user: Pick<ConceptUser, 'group_ids'>): boolean =>
  hasAccessToThisUser({
    user: { group_ids: user.group_ids },
    requiredRoles: [Roles.FullAdmin],
  });

/**
 * Whether a person sees a page: a full admin always, others through a role picked on it. Being
 * among those a page is shared with is membership, which needs no admin mode.
 */
export const maySeeConcept = (
  page: Pick<ConceptPage, 'audience'>,
  user: Pick<ConceptUser, 'group_ids' | 'member_group_ids'>,
): boolean =>
  isConceptAdmin(user) ||
  hasAccessToThisUser({
    user: { group_ids: user.member_group_ids ?? user.group_ids },
    requiredRoles: (page.audience ?? []).filter((role) => isRole(role)),
  });

/** The published state of a page, by its address. */
export const findPublishedConcept = async (
  payload: BasePayload,
  slug: string,
): Promise<ConceptPage | undefined> => {
  const { docs } = await payload.find({
    collection: 'concept-pages',
    where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    depth: 0,
    limit: 1,
    draft: false,
  });
  return docs[0];
};

/** The newest state of a page, drafts included. Only for a full admin. */
export const findLatestConcept = async (
  payload: BasePayload,
  slug: string,
): Promise<ConceptPage | undefined> => {
  const { docs } = await payload.find({
    collection: 'concept-pages',
    where: { slug: { equals: slug } },
    depth: 0,
    limit: 1,
    draft: true,
  });
  return docs[0];
};

/** The link behind a secret, if it opens this page right now. */
export const findUsableGuestLink = async (
  payload: BasePayload,
  pageId: string,
  token: unknown,
): Promise<ConceptGuestLink | undefined> => {
  if (!isGuestToken(token)) return undefined;
  const { docs } = await payload.find({
    collection: 'concept-guest-links',
    where: { and: [{ tokenHash: { equals: hashSecret(token) } }, { page: { equals: pageId } }] },
    depth: 0,
    limit: 1,
  });
  const [link] = docs;
  if (link === undefined || typeof link.revokedAt === 'string') return undefined;
  return new Date(link.expiresAt).getTime() > Date.now() ? link : undefined;
};

const noteVisit = async (payload: BasePayload, link: ConceptGuestLink): Promise<void> => {
  const lastUsed = typeof link.lastUsedAt === 'string' ? new Date(link.lastUsedAt).getTime() : 0;
  if (Date.now() - lastUsed < LAST_USED_EVERY_MS) return;
  try {
    await payload.update({
      collection: 'concept-guest-links',
      id: link.id,
      data: { lastUsedAt: new Date().toISOString() },
      depth: 0,
    });
  } catch (error: unknown) {
    logger.warn('Could not note the visit of a guest', {
      error,
      'concept_guest_link.id': link.id,
    });
  }
};

/**
 * Who a request comes from and whether they may see a page, asked again for every page, picture,
 * answer and PDF. A login with the right role comes before a guest link, so somebody of the
 * Ressort who opens one stays who they are. Undefined says no more than that: whoever may not see
 * a page does not learn whether there is one.
 */
export const resolveConceptAccess = async (
  payload: BasePayload,
  {
    slug,
    user,
    cookies,
    wantsDraft = false,
  }: {
    slug: string;
    user: ConceptUser | undefined;
    cookies: { get: (name: string) => { value: string } | undefined };
    /** the preview of a full admin; for everybody else it changes nothing */
    wantsDraft?: boolean;
  },
): Promise<ConceptAccess | undefined> => {
  if (!environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES) return undefined;
  const isFullAdmin = user !== undefined && isConceptAdmin(user);
  const page =
    wantsDraft && isFullAdmin
      ? await findLatestConcept(payload, slug)
      : await findPublishedConcept(payload, slug);
  if (page === undefined) return undefined;

  if (user !== undefined && maySeeConcept(page, user)) {
    return { page, viewer: { kind: 'user', userId: user.uuid, name: user.name, isFullAdmin } };
  }

  const cookie = parseGuestCookie(cookies.get(guestCookieName(page.id))?.value);
  const link = await findUsableGuestLink(payload, page.id, cookie?.token);
  if (cookie === undefined || link === undefined) return undefined;
  await noteVisit(payload, link);
  return {
    page,
    viewer: {
      kind: 'guest',
      linkId: link.id,
      guestId: hashSecret(cookie.browserSecret),
      seesOthers: link.showAnswers,
    },
  };
};
