import type { ConceptAccess, ConceptUser } from '@/features/concepts/api/concept-viewer';
import { resolveConceptAccess } from '@/features/concepts/api/concept-viewer';
import { auth } from '@/utils/auth';
import { isValidNextAuthUser } from '@/utils/auth-helpers';
import config from '@payload-config';
import { cookies } from 'next/headers';
import type { BasePayload } from 'payload';
import { getPayload } from 'payload';

export interface ConceptRequest {
  payload: BasePayload;
  user: ConceptUser | undefined;
  /** undefined when there is no such page or the person may not see it, which is told alike */
  access: ConceptAccess | undefined;
}

/** Who asks for a page, a picture or a PDF, and whether they may have it. Reads the cookies. */
export const readConceptRequest = async (
  slug: string,
  options: { wantsDraft?: boolean } = {},
): Promise<ConceptRequest> => {
  const [session, cookieStore, payload] = await Promise.all([
    auth(),
    cookies(),
    getPayload({ config }),
  ]);
  const user = isValidNextAuthUser(session?.user) ? session.user : undefined;
  const access = await resolveConceptAccess(payload, {
    slug,
    user,
    cookies: cookieStore,
    ...options,
  });
  return { payload, user, access };
};
