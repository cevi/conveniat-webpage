import { LoginScreen } from '@/app/(onboarding)/login/login-screen';
import { environmentVariables } from '@/config/environment-variables';
import type { ConceptRequest } from '@/features/concepts/api/concept-request';
import { readConceptRequest } from '@/features/concepts/api/concept-request';
import { findPublishedConcept } from '@/features/concepts/api/concept-viewer';
import { guestCookieName } from '@/features/concepts/api/guest-token';
import { loadConceptPage } from '@/features/concepts/api/load-concept-page';
import { ConceptGate, GuestLinkRenewal } from '@/features/concepts/components/concept-gate';
import { ConceptPageView } from '@/features/concepts/components/concept-page';
import { CONCEPT_LOCALE, CONCEPT_PATH } from '@/features/concepts/constants';
import { conceptText } from '@/features/concepts/texts';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type React from 'react';
import { cache } from 'react';

interface PageProperties {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Who may see the page is asked for every request, so nothing of it can be prerendered. */
export const instant = false;

/** Who asks for the page, read once for the page and its title. */
const readRequest = cache(async (slug: string, wantsDraft: boolean): Promise<ConceptRequest> => {
  // the session and the link are checked against the time of this request
  await connection();
  return readConceptRequest(slug, { wantsDraft });
});

export const viewport: Viewport = { width: 'device-width', initialScale: 1, colorScheme: 'light' };

export const generateMetadata = async ({
  params,
  searchParams,
}: PageProperties): Promise<Metadata> => {
  const robots = { index: false, follow: false };
  if (!environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES) return { robots };
  const [{ slug }, { preview }, locale] = await Promise.all([
    params,
    searchParams,
    getLocaleFromCookies(),
  ]);
  const { access } = await readRequest(slug, preview === 'true');
  // whoever may not see the page does not learn its title either
  return { robots, title: access?.page.title ?? conceptText('unavailableTitle', locale) };
};

/**
 * A concept page, for the roles picked on it and for the guests of its links. It is rendered for
 * every request, as access can end at any time. `?preview=true` shows a full admin the draft.
 */
const ConceptPageRoute: React.FC<PageProperties> = async ({ params, searchParams }) => {
  if (!environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES) notFound();
  const [{ slug }, { preview }, locale] = await Promise.all([
    params,
    searchParams,
    getLocaleFromCookies(),
  ]);
  const wantsDraft = preview === 'true';
  const { payload, user, access } = await readRequest(slug, wantsDraft);

  if (access === undefined) {
    const page = await findPublishedConcept(payload, slug);
    const cookieStore = await cookies();
    const returnPath = `${CONCEPT_PATH}/${encodeURIComponent(slug)}${wantsDraft ? '?preview=true' : ''}`;
    return (
      <ConceptGate
        slug={slug}
        locale={locale}
        isLoggedIn={user !== undefined}
        hadGuestAccess={page !== undefined && cookieStore.has(guestCookieName(page.id))}
        login={
          <div className="h-svh">
            <LoginScreen locale={locale} returnPath={returnPath} hasFailed={false} />
          </div>
        }
      />
    );
  }

  const { viewer } = access;
  // everybody but a full admin gets the published page, whatever the address says
  const isPreview = wantsDraft && viewer.kind === 'user' && viewer.isFullAdmin;
  return (
    <div lang={CONCEPT_LOCALE}>
      {viewer.kind === 'guest' && <GuestLinkRenewal slug={slug} />}
      <ConceptPageView page={await loadConceptPage(payload, access, { user, isPreview })} />
    </div>
  );
};

export default ConceptPageRoute;
