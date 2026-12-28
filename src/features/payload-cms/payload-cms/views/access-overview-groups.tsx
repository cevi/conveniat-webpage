import { toRoleTarget } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { ROLE_LABELS } from '@/features/payload-cms/payload-cms/access-rules/role-labels';
import type { Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { getFixedRoleGroupIds } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AccessGrantHistory } from '@/features/payload-cms/payload-cms/audit-log/access-grant-history';
import { AccessGrantDrawer } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-drawer';
import type { ListedGrant } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-list';
import { AccessGrantList } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-list';
import { accessOverviewGroupHref } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import { AccessGroupRights } from '@/features/payload-cms/payload-cms/components/access-overview/access-right-editor';
import {
  FactRow,
  FactsPanel,
} from '@/features/payload-cms/payload-cms/components/shared/facts-panel';
import { InfoHint } from '@/features/payload-cms/payload-cms/components/shared/info-hint';
import {
  ACCESS_OVERVIEW_TAB_PARAMETER,
  ACCESS_OVERVIEW_USER_PARAMETER,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { OverviewArea } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import type {
  GroupColumn,
  StoredGrant,
} from '@/features/payload-cms/payload-cms/views/access-overview-data';
import type { OverviewPageData } from '@/features/payload-cms/payload-cms/views/access-overview-page-data';
import {
  accessGrantTexts,
  capabilityLabels,
  levelLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { CheckIcon, ExternalLinkIcon, LockIcon } from 'lucide-react';
import Link from 'next/link';
import { stringify } from 'qs-esm';
import type React from 'react';

const countPeople = (count: number, locale: Locale): string =>
  `${count} ${count === 1 ? texts.person[locale] : texts.people[locale]}`;

/** More people than this are behind their count, so a large group does not push the rights away. */
const MAX_NAMES_SHOWN = 5;

/** Who is in a group, each a link to that person's rights. */
const GroupMembers: React.FC<{ data: OverviewPageData; column: GroupColumn }> = ({
  data: { adminRoute, locale },
  column,
}) => {
  const count = countPeople(column.memberCount, locale);
  const missing = column.neverLoggedInCount > 0 && (
    <p className="mt-1 mb-0 text-xs text-(--theme-elevation-600)">
      + {column.neverLoggedInCount} {texts.neverLoggedIn[locale]}
    </p>
  );
  if (column.memberCount === 0) {
    return (
      <>
        {count}
        {missing}
      </>
    );
  }
  const unlisted = column.memberCount - column.members.length;
  const names = (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
      {column.members.map((member) => (
        <li key={member.id}>
          <Link
            href={`${adminRoute}/access-overview?${stringify({
              [ACCESS_OVERVIEW_TAB_PARAMETER]: 'people',
              [ACCESS_OVERVIEW_USER_PARAMETER]: member.id,
            })}`}
            className="underline-offset-2 hover:underline"
          >
            {member.name}
          </Link>
        </li>
      ))}
      {unlisted > 0 && (
        <li>
          + {unlisted} {texts.moreMembers[locale]}
        </li>
      )}
    </ul>
  );
  return (
    <>
      {column.memberCount > MAX_NAMES_SHOWN ? (
        <details>
          <summary className="mb-1 cursor-pointer underline-offset-2 hover:underline">
            {count}
          </summary>
          {names}
        </details>
      ) : (
        names
      )}
      {missing}
    </>
  );
};

/** The areas a subject reaches nothing in, by name. */
export const AreasWithoutAccess: React.FC<{ areas: OverviewArea[]; locale: Locale }> = ({
  areas,
  locale,
}) =>
  areas.length === 0 ? undefined : (
    <>
      <h3 className="mt-6 mb-1 text-sm font-semibold text-(--theme-elevation-600)">
        {texts.mayNot[locale]}
      </h3>
      <p className="m-0 text-sm text-(--theme-elevation-600)">
        {areas.map((area) => `${area.section} · ${area.name}`).join(', ')}
      </p>
    </>
  );

/** A right in words, with who gave it and when. */
const listGrant = (
  grant: StoredGrant,
  { areas, grantableRoles, locale }: OverviewPageData,
): ListedGrant => {
  const role = grantableRoles.find(({ value }) => toRoleTarget(value) === grant.target);
  const entry = areas
    .flatMap((area) => area.entries)
    .find((candidate) => candidate.key === grant.target);
  const level = grant.level === undefined ? '' : `: ${levelLabels[grant.level][locale]}`;
  const date = new Date(grant.givenAt).toLocaleDateString(`${locale}-CH`, {
    timeZone: 'Europe/Zurich',
  });
  return {
    id: grant.id,
    label:
      role === undefined
        ? `${entry?.label ?? grant.target}${level}`
        : `${texts.fixedRole[locale]}: ${role.label}`,
    origin:
      grant.givenBy === '' ? date : `${accessGrantTexts.givenBy[locale]} ${grant.givenBy}, ${date}`,
  };
};

/** The roles of a group that the server settings give it. */
const listFixedRoles = ({ groupId, roles }: GroupColumn): Roles[] =>
  roles.filter((role) => getFixedRoleGroupIds(role).includes(groupId));

const toHeldRoles = ({ columns }: OverviewPageData): Record<number, string[]> =>
  Object.fromEntries(columns.map(({ groupId, roles }) => [groupId, roles]));

/** The roles of a group: first those the server settings give it, then those given here. */
const GroupRoles: React.FC<{ column: GroupColumn; locale: Locale }> = ({ column, locale }) => {
  const fixed = listFixedRoles(column);
  const given = column.roles.filter((role) => !fixed.includes(role));
  const toNames = (roles: Roles[]): string =>
    roles.map((role) => ROLE_LABELS[role][locale]).join(', ');
  return (
    <span className="flex flex-col gap-1">
      {fixed.length > 0 && (
        <span className="flex flex-wrap items-center gap-x-2">
          {toNames(fixed)}
          <span className="inline-flex items-center gap-1.5 text-(--theme-elevation-600)">
            <LockIcon className="size-3.5 shrink-0" aria-hidden />
            {accessGrantTexts.roleFixed[locale]}
          </span>
        </span>
      )}
      {given.length > 0 && (
        <span className="flex flex-wrap items-center gap-x-2">
          {toNames(given)}
          <span className="text-(--theme-elevation-600)">{accessGrantTexts.givenHere[locale]}</span>
        </span>
      )}
    </span>
  );
};

/** Everything one Cevi.DB group opens. */
const GroupDetail: React.FC<{ data: OverviewPageData; column: GroupColumn }> = ({
  data,
  column,
}) => {
  const { areas, capabilities, groups, hitobitoUrl, locale } = data;
  const group = groups.find((candidate) => candidate.id === column.groupId);
  const name = group?.name ?? '';
  const hasFixedRoles =
    column.roles.length > 0 && listFixedRoles(column).length === column.roles.length;
  const granted = capabilities.filter((capability) => column.access.capabilities[capability]);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <FactsPanel
        header={
          <>
            <h2 className="m-0 text-xl font-semibold">{name}</h2>
            <AccessGrantDrawer
              groupId={column.groupId}
              areas={areas}
              roles={data.grantableRoles}
              heldRoles={toHeldRoles(data)}
              adminRoute={data.adminRoute}
              apiRoute={data.apiRoute}
              locale={locale}
              label={accessGrantTexts.give[locale]}
            />
          </>
        }
      >
        <FactRow label={texts.group[locale]}>
          <a
            href={`${hitobitoUrl}/groups/${column.groupId}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 underline underline-offset-2"
          >
            {texts.ceviDatabaseGroup[locale]} {column.groupId}
            <ExternalLinkIcon className="size-3.5" aria-hidden />
          </a>
        </FactRow>
        {column.roles.length > 0 && (
          <FactRow label={texts.fixedRole[locale]}>
            <GroupRoles column={column} locale={locale} />
          </FactRow>
        )}
        <FactRow
          label={texts.tabPeople[locale]}
          hint={<InfoHint locale={locale}>{texts.memberNote[locale]}</InfoHint>}
        >
          <GroupMembers data={data} column={column} />
        </FactRow>
        {granted.length > 0 && (
          <FactRow label={texts.generalRights[locale]}>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {granted.map((capability) => (
                <li key={capability} className="flex items-center gap-2">
                  <CheckIcon className="size-4 shrink-0" aria-hidden />
                  {capabilityLabels[capability][locale]}
                </li>
              ))}
            </ul>
          </FactRow>
        )}
      </FactsPanel>

      {column.grants.length > 0 && (
        <section className="rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) px-5 py-3 shadow-sm">
          <h3 className="m-0 text-base font-semibold">{accessGrantTexts.heading[locale]}</h3>
          <AccessGrantList
            grants={column.grants.map((grant) => listGrant(grant, data))}
            groupName={name}
            apiRoute={data.apiRoute}
            locale={locale}
          />
        </section>
      )}

      <section>
        <h3 className="m-0 text-base font-semibold">{texts.collectionRights[locale]}</h3>
        <p className="mt-1 mb-3 text-sm text-(--theme-elevation-600)">
          {hasFixedRoles ? (
            <span className="inline-flex items-center gap-1.5">
              <LockIcon className="size-3.5 shrink-0" aria-hidden />
              {accessGrantTexts.lockedHint[locale]}
            </span>
          ) : (
            accessGrantTexts.changeHint[locale]
          )}
        </p>
        <AccessGroupRights
          key={column.groupId}
          areas={areas}
          group={{
            id: column.groupId,
            name,
            roles: group?.roles ?? '',
            // the rules answer for the group, not for each of its roles
            roleOrigin:
              column.roles.length > 1
                ? accessGrantTexts.fromOneRole[locale]
                : `${texts.fixedRole[locale]} ${group?.roles ?? ''}`,
            hasFixedRoles,
            grantIds: Object.fromEntries(
              column.grants
                .filter((grant) => grant.level !== undefined)
                .map((grant) => [grant.target, grant.id]),
            ),
          }}
          apiRoute={data.apiRoute}
          locale={locale}
        />
      </section>

      <AccessGrantHistory
        groupId={column.groupId}
        adminRoute={data.adminRoute}
        entities={data.entities}
        locale={locale}
      />
    </div>
  );
};

/** The tab that answers what a Cevi.DB group opens: the groups on the left, one of them on the right. */
export const AccessOverviewGroups: React.FC<{
  data: OverviewPageData;
  selectedGroupId: number | undefined;
}> = ({ data, selectedGroupId }) => {
  const { adminRoute, columns, groups, locale } = data;
  const selected = columns.find((column) => column.groupId === selectedGroupId) ?? columns[0];
  if (selected === undefined) return <p>{texts.nobody[locale]}</p>;

  return (
    <div className="grid gap-8 md:grid-cols-[16rem_1fr]">
      <nav aria-label={texts.tabGroups[locale]}>
        <ul className="m-0 flex list-none flex-wrap gap-1 rounded-(--style-radius-m) border border-solid border-(--theme-elevation-200) bg-(--theme-elevation-50) p-1.5 md:flex-col">
          {columns.map((column) => {
            const isSelected = column.groupId === selected.groupId;
            return (
              <li key={column.groupId}>
                <Link
                  href={accessOverviewGroupHref(adminRoute, column.groupId)}
                  aria-current={isSelected ? 'page' : undefined}
                  className={cn(
                    'block rounded-sm px-3 py-2 no-underline hover:bg-(--theme-elevation-100)',
                    {
                      'bg-(--theme-elevation-0) font-semibold shadow-sm hover:bg-(--theme-elevation-0)':
                        isSelected,
                    },
                  )}
                >
                  {groups.find((group) => group.id === column.groupId)?.name}
                  <span className="block text-xs font-normal text-(--theme-elevation-600)">
                    {column.groupId} · {countPeople(column.memberCount, locale)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-4">
          <AccessGrantDrawer
            groupId={undefined}
            areas={data.areas}
            roles={data.grantableRoles}
            heldRoles={toHeldRoles(data)}
            adminRoute={adminRoute}
            apiRoute={data.apiRoute}
            locale={locale}
            label={accessGrantTexts.giveOther[locale]}
          />
        </div>
      </nav>
      <GroupDetail data={data} column={selected} />
    </div>
  );
};
