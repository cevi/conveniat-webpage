import { environmentVariables } from '@/config/environment-variables';
import { refreshAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/refresh-access-grants';
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
} from '@/features/payload-cms/payload-cms/access-rules/role-labels';
import {
  GRANTABLE_ROLES,
  isFullAdmin,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AccessOverviewAreaList } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-area-list';
import { AccessOverviewFinder } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-finder';
import {
  ACCESS_OVERVIEW_GROUP_PARAMETER,
  ACCESS_OVERVIEW_TAB_PARAMETER,
  ACCESS_OVERVIEW_USER_PARAMETER,
  getAdminLocale,
  listAdminEntities,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { buildAreas } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import {
  listCapabilities,
  loadEveryoneAccess,
  loadGroupColumns,
  loadPerson,
} from '@/features/payload-cms/payload-cms/views/access-overview-data';
import { AccessOverviewGroups } from '@/features/payload-cms/payload-cms/views/access-overview-groups';
import type { OverviewPageData } from '@/features/payload-cms/payload-cms/views/access-overview-page-data';
import { AccessOverviewPerson } from '@/features/payload-cms/payload-cms/views/access-overview-person';
import {
  capabilityLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Gutter, SetStepNav } from '@payloadcms/ui';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps } from 'payload';
import type React from 'react';

const TABS = {
  areas: texts.tabAreas,
  groups: texts.tabGroups,
  people: texts.tabPeople,
} satisfies Record<string, StaticTranslationString>;

type Tab = keyof typeof TABS;

const isTab = (value: unknown): value is Tab => typeof value === 'string' && value in TABS;

const TabLinks: React.FC<{ current: Tab; adminRoute: string; locale: Locale }> = ({
  current,
  adminRoute,
  locale,
}) => (
  <nav className="mb-6 flex gap-6 border-0 border-b border-solid border-(--theme-elevation-150)">
    {(Object.keys(TABS) as Tab[]).map((tab) => (
      <Link
        key={tab}
        href={`${adminRoute}/access-overview?${ACCESS_OVERVIEW_TAB_PARAMETER}=${tab}`}
        aria-current={tab === current ? 'page' : undefined}
        className={cn(
          '-mb-px border-0 border-b-2 border-solid border-transparent py-2 text-(--theme-elevation-600) no-underline',
          {
            'border-(--theme-elevation-1000) font-semibold text-(--theme-elevation-1000)':
              tab === current,
          },
        )}
      >
        {TABS[tab][locale]}
      </Link>
    ))}
  </nav>
);

/**
 * Admin view at `/admin/access-overview`, read three ways: by area, which Cevi.DB groups reach it;
 * by group, what it opens; by person, what they may do and through which group. Everything is
 * computed by running the real access rules, so the page cannot drift from them. Only full admins
 * may open it; everyone else is sent back to the dashboard.
 */
export default async function AccessOverviewView({
  initPageResult,
  params,
  searchParams,
  viewActions,
}: AdminViewServerProps): Promise<React.ReactElement> {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;
  const adminRoute = payload.config.routes.admin;

  if (!user || !isFullAdmin({ req })) redirect(adminRoute);
  const locale: Locale = getAdminLocale(i18n);

  const requestedTab = searchParams?.[ACCESS_OVERVIEW_TAB_PARAMETER];
  const requestedUser = searchParams?.[ACCESS_OVERVIEW_USER_PARAMETER];
  // a link that names only a person means that person
  const fallbackTab: Tab = typeof requestedUser === 'string' ? 'people' : 'areas';
  const tab: Tab = isTab(requestedTab) ? requestedTab : fallbackTab;

  // another replica may have saved the change this page is opened to show
  await refreshAccessGrants(payload);

  const entities = listAdminEntities(payload.config, i18n);
  const ownId = String(user.id);
  const loadRequestedPerson = async (): ReturnType<typeof loadPerson> => {
    if (tab !== 'people') return undefined;
    const requested =
      typeof requestedUser === 'string'
        ? await loadPerson(requestedUser, entities, req)
        : undefined;
    // a link to someone who no longer exists shows the admin's own access instead
    return requested ?? (await loadPerson(ownId, entities, req));
  };
  const [columns, everyone, person] = await Promise.all([
    loadGroupColumns(entities, req),
    loadEveryoneAccess(entities, req),
    loadRequestedPerson(),
  ]);

  const capabilities = listCapabilities();
  const data: OverviewPageData = {
    locale,
    adminRoute,
    apiRoute: payload.config.routes.api,
    hitobitoUrl: environmentVariables.HITOBITO_FORWARD_URL,
    entities,
    capabilities,
    areas: buildAreas({ entities, groups: columns, everyone, adminRoute, locale }),
    everyone,
    columns,
    groups: columns.map((column) => ({
      id: column.groupId,
      name: column.name ?? `${texts.group[locale]} ${column.groupId}`,
      roles: column.roles.map((role) => ROLE_LABELS[role][locale]).join(', '),
      generalRights: capabilities
        // whoever reaches an entry opens the panel anyway
        .filter((capability) => capability !== 'adminPanel')
        .filter((capability) => column.access.capabilities[capability])
        .map((capability) => capabilityLabels[capability][locale]),
    })),
    grantableRoles: GRANTABLE_ROLES.map((role) => ({
      value: role,
      label: ROLE_LABELS[role][locale],
      description: ROLE_DESCRIPTIONS[role][locale],
    })),
  };

  return (
    <DefaultTemplate
      i18n={i18n}
      {...(adminLocale === undefined ? {} : { locale: adminLocale })}
      {...(params === undefined ? {} : { params })}
      payload={payload}
      permissions={permissions}
      {...(searchParams === undefined ? {} : { searchParams })}
      {...(viewActions === undefined ? {} : { viewActions })}
      user={user}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: texts.title[locale] }]} />
      <Gutter className="pt-8 pb-16">
        <h1 className="mb-1 text-3xl font-bold">{texts.title[locale]}</h1>
        <p className="mb-4 max-w-3xl text-(--theme-elevation-600)">{texts.intro[locale]}</p>
        <TabLinks current={tab} adminRoute={adminRoute} locale={locale} />
        {tab === 'areas' && (
          <>
            <AccessOverviewFinder
              areas={data.areas}
              groups={data.groups}
              hitobitoUrl={data.hitobitoUrl}
              adminRoute={adminRoute}
              locale={locale}
            />
            <AccessOverviewAreaList
              areas={data.areas}
              groups={data.groups}
              adminRoute={adminRoute}
              locale={locale}
            />
          </>
        )}
        {tab === 'groups' && (
          <AccessOverviewGroups
            data={data}
            selectedGroupId={Number(searchParams?.[ACCESS_OVERVIEW_GROUP_PARAMETER])}
          />
        )}
        {tab === 'people' && person !== undefined && (
          <AccessOverviewPerson
            data={data}
            person={person}
            isSelf={person.id === ownId}
            apiRoute={data.apiRoute}
            req={req}
          />
        )}
      </Gutter>
    </DefaultTemplate>
  );
}
