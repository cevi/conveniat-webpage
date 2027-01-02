import type { UserBlock } from '@/features/next-auth/user-blocks/user-blocks';
import { listUserBlocks } from '@/features/next-auth/user-blocks/user-blocks';
import { isFullAdmin } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { BLOCKED_PEOPLE_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { recordPeopleShown } from '@/features/payload-cms/payload-cms/audit-log/record-people-shown';
import { UnblockUserButton } from '@/features/payload-cms/payload-cms/components/user-block/unblock-user-button';
import {
  blockedPeopleColumns,
  blockedPeopleIntro,
  blockedPeopleTitle,
  nobodyBlockedText,
} from '@/features/payload-cms/payload-cms/components/user-block/user-block-texts';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale } from '@/types/types';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Gutter, SetStepNav, Table } from '@payloadcms/ui';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps, Column } from 'payload';
import type React from 'react';

const DATE_LOCALES: Record<Locale, string> = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH' };

/**
 * Admin view at `/admin/blocked-people`: everybody a full admin blocked from the app, with a button
 * that unblocks them. It also reaches a block whose user was merged away. Whom it showed is an
 * entry of the audit log.
 */
export default async function BlockedPeopleView({
  initPageResult,
  params,
  searchParams,
  viewActions,
}: AdminViewServerProps): Promise<React.ReactElement> {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;
  const adminRoute = payload.config.routes.admin;
  if (!user || !isFullAdmin({ req })) redirect(adminRoute);

  const locale = getAdminLocale(i18n);
  const blocks = await listUserBlocks();
  await recordPeopleShown(req, {
    area: 'access',
    entity: BLOCKED_PEOPLE_ENTITY,
    ids: blocks.map(({ ceviDbUuid }) => String(ceviDbUuid)),
  });
  const { docs: people } = await payload.find({
    collection: 'users',
    where: { cevi_db_uuid: { in: blocks.map(({ ceviDbUuid }) => ceviDbUuid) } },
    pagination: false,
    depth: 0,
    select: { cevi_db_uuid: true },
  });
  const userIds = new Map(people.map((person) => [person.cevi_db_uuid, person.id]));

  const dateTime = new Intl.DateTimeFormat(DATE_LOCALES[locale], {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Zurich',
  });
  const toColumn = (
    accessor: keyof typeof blockedPeopleColumns,
    render: (block: UserBlock) => React.ReactNode,
  ): Column => ({
    accessor,
    active: true,
    field: { name: accessor, type: 'text' },
    Heading: blockedPeopleColumns[accessor][locale],
    renderedCells: blocks.map((block) => <span key={block.ceviDbUuid}>{render(block)}</span>),
  });

  const columns: Column[] = [
    toColumn('person', ({ ceviDbUuid, userName }) => {
      const userId = userIds.get(ceviDbUuid);
      return userId === undefined ? (
        userName
      ) : (
        <Link href={`${adminRoute}/collections/users/${userId}`}>{userName}</Link>
      );
    }),
    toColumn('since', ({ createdAt }) => (
      <span className="tabular-nums">{dateTime.format(createdAt)}</span>
    )),
    toColumn('by', ({ blockedByName }) => blockedByName),
    toColumn('reason', ({ reason }) => <span className="wrap-anywhere">{reason}</span>),
    toColumn('action', ({ ceviDbUuid, userName }) => (
      <UnblockUserButton ceviDatabaseId={ceviDbUuid} name={userName} locale={locale} />
    )),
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
      <SetStepNav nav={[{ label: blockedPeopleTitle[locale] }]} />
      <Gutter className="flex flex-col gap-6 pt-8 pb-16">
        <div>
          <h1 className="mb-1 text-3xl font-bold">{blockedPeopleTitle[locale]}</h1>
          <p className="m-0 max-w-3xl text-(--theme-elevation-600)">{blockedPeopleIntro[locale]}</p>
        </div>
        {blocks.length === 0 ? (
          <p className="m-0 text-(--theme-elevation-600)">{nobodyBlockedText[locale]}</p>
        ) : (
          <div className="overflow-x-auto [&_.table]:m-0 [&_table]:w-full">
            <Table data={blocks.map(({ ceviDbUuid }) => ({ id: ceviDbUuid }))} columns={columns} />
          </div>
        )}
      </Gutter>
    </DefaultTemplate>
  );
}
