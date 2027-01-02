import type { ListedAdminSession } from '@/features/next-auth/admin-mode/admin-sessions';
import { listOpenAdminSessions } from '@/features/next-auth/admin-mode/admin-sessions';
import { countryName } from '@/features/next-auth/login-audit/login-notification-texts';
import { getRolesOfGroups, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { ADMIN_SESSIONS_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { recordPeopleShown } from '@/features/payload-cms/payload-cms/audit-log/record-people-shown';
import {
  adminSessionColumns,
  adminSessionsIntro,
  adminSessionsTitle,
  allAdminSessionsIntro,
  noAdminSessionsText,
  thisSessionText,
} from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import { AdminSessionEndButton } from '@/features/payload-cms/payload-cms/components/admin-mode/admin-session-end-button';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale } from '@/types/types';
import { getCachedSession } from '@/utils/auth';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Gutter, Pill, SetStepNav, Table } from '@payloadcms/ui';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps, Column } from 'payload';
import type React from 'react';

const DATE_LOCALES: Record<Locale, string> = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH' };

const toColumn = (accessor: string, heading: string, renderedCells: React.ReactNode[]): Column => ({
  accessor,
  active: true,
  field: { name: accessor, type: 'text' },
  Heading: heading,
  renderedCells,
});

/**
 * The session whose `admin_mode_until` this is. Each session begins with a Cevi.DB login of its
 * own, so two of one person never end in the same second.
 */
const isCurrentSession = (session: ListedAdminSession, adminModeUntil: number): boolean =>
  Math.floor(session.expires.getTime() / 1000) === adminModeUntil;

/**
 * Admin view at `/admin/sessions`: the open admin sessions, each with a button that ends
 * it. Somebody in admin mode sees their own, a full admin everybody's. Without admin mode the
 * page sends to the dashboard, which then asks for it. Whose sessions a full admin saw is an
 * entry of the audit log.
 */
export default async function AdminSessionsView({
  initPageResult,
  params,
  searchParams,
  viewActions,
}: AdminViewServerProps): Promise<React.ReactElement> {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;
  const adminRoute = payload.config.routes.admin;

  const session = await getCachedSession();
  const adminModeUntil = session?.user.admin_mode_until;
  const userId = session?.user.uuid;
  if (!user || adminModeUntil === undefined || userId === undefined) redirect(adminRoute);

  const locale: Locale = getAdminLocale(i18n);
  const isFullAdmin = getRolesOfGroups(session?.user.group_ids ?? []).includes(Roles.FullAdmin);
  const sessions = await listOpenAdminSessions(isFullAdmin ? undefined : userId);
  await recordPeopleShown(req, {
    area: 'login',
    entity: ADMIN_SESSIONS_ENTITY,
    ids: sessions.map((entry) => entry.userId),
  });

  const dateTime = new Intl.DateTimeFormat(DATE_LOCALES[locale], {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Zurich',
  });
  const cells = (render: (session: ListedAdminSession) => React.ReactNode): React.ReactNode[] =>
    sessions.map((entry) => <span key={entry.id}>{render(entry)}</span>);

  const columns: Column[] = [
    ...(isFullAdmin
      ? [
          toColumn(
            'person',
            adminSessionColumns.person[locale],
            cells((entry) => entry.userName),
          ),
        ]
      : []),
    toColumn(
      'started',
      adminSessionColumns.started[locale],
      cells((entry) => (
        <span className="flex flex-wrap items-center gap-2">
          <span className="tabular-nums">{dateTime.format(entry.createdAt)}</span>
          {entry.userId === userId && isCurrentSession(entry, adminModeUntil) && (
            <Pill size="small" pillStyle="success">
              {thisSessionText[locale]}
            </Pill>
          )}
        </span>
      )),
    ),
    toColumn(
      'lastUsed',
      adminSessionColumns.lastUsed[locale],
      cells((entry) => <span className="tabular-nums">{dateTime.format(entry.lastUsedAt)}</span>),
    ),
    toColumn(
      'endsAt',
      adminSessionColumns.endsAt[locale],
      cells((entry) => <span className="tabular-nums">{dateTime.format(entry.endsAt)}</span>),
    ),
    toColumn(
      'country',
      adminSessionColumns.country[locale],
      cells((entry) => (entry.country === undefined ? '–' : countryName(entry.country, locale))),
    ),
    toColumn(
      'action',
      adminSessionColumns.action[locale],
      sessions.map((entry) => (
        <AdminSessionEndButton
          key={entry.id}
          id={entry.id}
          isCurrent={entry.userId === userId && isCurrentSession(entry, adminModeUntil)}
          locale={locale}
        />
      )),
    ),
  ];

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
      <SetStepNav nav={[{ label: adminSessionsTitle[locale] }]} />
      <Gutter className="flex flex-col gap-6 pt-8 pb-16">
        <div>
          <h1 className="mb-1 text-3xl font-bold">{adminSessionsTitle[locale]}</h1>
          <p className="m-0 max-w-3xl text-(--theme-elevation-600)">{adminSessionsIntro[locale]}</p>
          {isFullAdmin && (
            <p className="m-0 mt-2 max-w-3xl text-(--theme-elevation-600)">
              {allAdminSessionsIntro[locale]}
            </p>
          )}
        </div>
        {sessions.length === 0 ? (
          <p className="m-0 text-(--theme-elevation-600)">{noAdminSessionsText[locale]}</p>
        ) : (
          <div className="overflow-x-auto [&_.table]:m-0 [&_table]:w-full">
            <Table data={sessions.map(({ id }) => ({ id }))} columns={columns} />
          </div>
        )}
      </Gutter>
    </DefaultTemplate>
  );
}
