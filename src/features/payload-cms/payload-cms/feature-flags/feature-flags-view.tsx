import { environmentVariables } from '@/config/environment-variables';
import { findPublishedConcept, maySeeConcept } from '@/features/concepts/api/concept-viewer';
import { CONCEPT_PATH } from '@/features/concepts/constants';
import type { ConceptPageSlug } from '@/features/concepts/payload-cms/concept-page-names';
import { getUserGroups, isFullAdmin } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { FeatureFlagList } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-list';
import { featureFlagTexts as texts } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-page-texts';
import type { LastSwitched } from '@/features/payload-cms/payload-cms/feature-flags/last-switched';
import { loadLastSwitched } from '@/features/payload-cms/payload-cms/feature-flags/last-switched';
import { ServerSettingsList } from '@/features/payload-cms/payload-cms/feature-flags/server-settings-list';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { toFeatureFlagValues } from '@/lib/feature-flags';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Gutter, SetStepNav } from '@payloadcms/ui';
import Link from 'next/link';
import type { DocumentViewServerProps, PayloadRequest } from 'payload';
import type React from 'react';

const SLUG = 'app-feature-flags';
const GUIDE: ConceptPageSlug = 'feature-flags';
const TAB_PARAMETER = 'tab';

/** The address of the guide, where it is published and the user may read it. */
const findGuideUrl = async ({ payload, user }: PayloadRequest): Promise<string | undefined> => {
  if (!environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES) return undefined;
  const page = await findPublishedConcept(payload, GUIDE);
  const reader = { group_ids: getUserGroups(user).map(({ id }) => id) };
  return page !== undefined && maySeeConcept(page, reader) ? `${CONCEPT_PATH}/${GUIDE}` : undefined;
};

const toChanges = (
  last: Record<string, LastSwitched>,
  locale: Locale,
): Record<string, { date: string; person: string }> =>
  Object.fromEntries(
    Object.entries(last).map(([name, { at, by }]) => [
      name,
      {
        date: at.toLocaleDateString(locale === 'en' ? 'en-GB' : `${locale}-CH`, {
          timeZone: 'Europe/Zurich',
        }),
        person: by,
      },
    ]),
  );

const TabLinks: React.FC<{ isServerTab: boolean; pageUrl: string; locale: Locale }> = ({
  isServerTab,
  pageUrl,
  locale,
}) => (
  <nav className="mb-6 flex gap-6 border-0 border-b border-solid border-(--theme-elevation-150)">
    {[
      { href: pageUrl, label: texts.tabApp[locale], isCurrent: !isServerTab },
      {
        href: `${pageUrl}?${TAB_PARAMETER}=server`,
        label: texts.tabServer[locale],
        isCurrent: isServerTab,
      },
    ].map(({ href, label, isCurrent }) => (
      <Link
        key={href}
        href={href}
        aria-current={isCurrent ? 'page' : undefined}
        className={cn(
          '-mb-px border-0 border-b-2 border-solid border-transparent py-2 text-(--theme-elevation-600) no-underline',
          {
            'border-(--theme-elevation-1000) font-semibold text-(--theme-elevation-1000)':
              isCurrent,
          },
        )}
      >
        {label}
      </Link>
    ))}
  </nav>
);

/**
 * The page of the feature flags, in place of Payload's form: the switches of the app, each saved
 * on its own, and for full admins what the server was started with. Whoever was given the page in
 * the access overview sees the switches alone.
 */
const FeatureFlagsView = async ({
  doc,
  initPageResult,
  searchParams,
}: DocumentViewServerProps): Promise<React.ReactElement> => {
  const { req, permissions } = initPageResult;
  const { admin: adminRoute, api: apiRoute } = req.payload.config.routes;
  const locale = getAdminLocale(req.i18n);
  const seesServer = isFullAdmin({ req });
  const isServerTab = seesServer && searchParams?.[TAB_PARAMETER] === 'server';
  const [guideUrl, last] = await Promise.all([
    findGuideUrl(req),
    isServerTab ? {} : loadLastSwitched(),
  ]);

  return (
    <>
      <SetStepNav nav={[{ label: texts.title[locale] }]} />
      <Gutter className="pt-8 pb-16">
        <h1 className="mb-1 text-3xl font-bold">{texts.title[locale]}</h1>
        <p className="mb-4 max-w-3xl text-(--theme-elevation-600)">
          {texts.introApp[locale]} {new URL(environmentVariables.APP_HOST_URL).host}.{' '}
          {texts.introSwitch[locale]}
        </p>
        {seesServer && (
          <TabLinks
            isServerTab={isServerTab}
            pageUrl={`${adminRoute}/globals/${SLUG}`}
            locale={locale}
          />
        )}
        {isServerTab ? (
          <ServerSettingsList guideUrl={guideUrl} adminRoute={adminRoute} locale={locale} />
        ) : (
          <FeatureFlagList
            values={toFeatureFlagValues(doc)}
            changes={toChanges(last, locale)}
            canSwitch={permissions.globals?.[SLUG]?.update === true}
            url={`${apiRoute}/globals/${SLUG}?depth=0`}
            guideUrl={guideUrl}
            locale={locale}
          />
        )}
      </Gutter>
    </>
  );
};

export default FeatureFlagsView;
