import { toRoleTarget } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { AccessGrantDrawer } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-drawer';
import type { ListedGrant } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-list';
import { AccessGrantList } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-list';
import { accessOverviewGroupHref } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import { summariseArea } from '@/features/payload-cms/payload-cms/utils/access-levels';
import {
  ACCESS_OVERVIEW_TAB_PARAMETER,
  ACCESS_OVERVIEW_USER_PARAMETER,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type {
  EntryRights,
  OverviewArea,
} from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import { describeShare } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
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
import { CheckIcon } from 'lucide-react';
import Link from 'next/link';
import { stringify } from 'qs-esm';
import type React from 'react';

const countPeople = (count: number, locale: Locale): string =>
  `${count} ${count === 1 ? texts.person[locale] : texts.people[locale]}`;

/** Who is in a group: the count, which opens the names, each a link to that person's rights. */
const GroupMembers: React.FC<{ data: OverviewPageData; column: GroupColumn }> = ({
  data: { adminRoute, locale },
  column,
}) => {
  const count = countPeople(column.memberCount, locale);
  if (column.memberCount === 0) return <p className="m-0">{count}</p>;
  const unlisted = column.memberCount - column.members.length;
  return (
    <details>
      <summary className="cursor-pointer underline-offset-2 hover:underline">{count}</summary>
      <ul className="m-0 mt-1 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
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
      <p className="mt-1 mb-0 text-xs">{texts.memberNote[locale]}</p>
    </details>
  );
};

/** One area of a subject: its levels, which open the exact rights on each entry. */
export const AreaRights: React.FC<{
  area: OverviewArea;
  /** The subject's rights on the entries of the area, in their order. */
  rights: EntryRights[];
  ceilings: OverviewArea['entries'][number]['ceiling'][];
  /** What to show next to the area, such as the groups the rights come from. */
  reason?: React.ReactNode;
  /** The same for each entry, in their order. */
  entryReasons?: React.ReactNode[];
  locale: Locale;
}> = ({ area, rights, ceilings, reason, entryReasons = [], locale }) => {
  const labels = area.entries.map((entry) => entry.label);
  const shares = summariseArea(
    rights.map((entry) => entry.level),
    ceilings,
  );
  return (
    <details className="border-0 border-b border-solid border-(--theme-elevation-150) py-2.5">
      <summary className="cursor-pointer">
        <span className="inline-grid w-[calc(100%-1.5rem)] items-baseline gap-x-6 gap-y-1 align-top md:grid-cols-[17rem_1fr_auto]">
          <span className="font-semibold">
            {area.section} · {area.name}
          </span>
          <span>
            {shares.map((share) => (
              <span key={share.level} className="block">
                {levelLabels[share.level][locale]}{' '}
                <span className="text-xs text-(--theme-elevation-600)">
                  {describeShare(share, labels, locale)}
                </span>
              </span>
            ))}
          </span>
          {reason}
        </span>
      </summary>
      <ul className="m-0 mt-2 list-none p-0 pl-4 text-sm">
        {area.entries.map((entry, position) => {
          const entryRights = rights[position];
          if (entryRights?.level === undefined) return;
          return (
            <li
              key={entry.key}
              className="grid items-baseline gap-x-6 gap-y-1 border-0 border-t border-dashed border-(--theme-elevation-150) py-1.5 md:grid-cols-[16rem_1fr_auto]"
            >
              <Link href={entry.href} className="underline-offset-2 hover:underline">
                {entry.label}
              </Link>
              <span>
                {entryRights.rights}
                {entryRights.apiOnly && (
                  <span className="ml-2 text-xs text-(--theme-elevation-600)">
                    {texts.apiOnly[locale]}
                  </span>
                )}
              </span>
              {entryReasons[position]}
            </li>
          );
        })}
      </ul>
    </details>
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

/** Everything one Cevi.DB group opens. */
const GroupDetail: React.FC<{ data: OverviewPageData; column: GroupColumn }> = ({
  data,
  column,
}) => {
  const { areas, capabilities, groups, hitobitoUrl, locale } = data;
  const group = groups.find((candidate) => candidate.id === column.groupId);
  const granted = capabilities.filter((capability) => column.access.capabilities[capability]);
  const rightsOf = (area: OverviewArea): EntryRights[] =>
    area.entries.flatMap((entry) => entry.groups[column.groupId] ?? []);
  const isReached = (area: OverviewArea): boolean =>
    rightsOf(area).some((rights) => rights.level !== undefined);

  return (
    <div className="min-w-0">
      <h2 className="m-0 text-xl font-semibold">{group?.name}</h2>
      <div className="mt-1 text-sm text-(--theme-elevation-600)">
        <p className="m-0">
          Cevi.DB {column.groupId} ·{' '}
          <a
            href={`${hitobitoUrl}/groups/${column.groupId}`}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            {texts.openInCeviDatabase[locale]}
          </a>
        </p>
        {column.roles.length > 0 && (
          <p className="m-0">
            {texts.fixedRole[locale]}: {group?.roles}
          </p>
        )}
        <GroupMembers data={data} column={column} />
      </div>

      <h3 className="mt-6 mb-1 text-sm font-semibold text-(--theme-elevation-600)">
        {accessGrantTexts.heading[locale]}
      </h3>
      <p className="mt-0 mb-2 text-xs text-(--theme-elevation-600)">
        {accessGrantTexts.explanation[locale]}
      </p>
      <AccessGrantList
        grants={column.grants.map((grant) => listGrant(grant, data))}
        groupName={group?.name ?? ''}
        apiRoute={data.apiRoute}
        locale={locale}
      />
      <div className="mt-3">
        <AccessGrantDrawer
          groupId={column.groupId}
          areas={areas}
          roles={data.grantableRoles}
          adminRoute={data.adminRoute}
          apiRoute={data.apiRoute}
          locale={locale}
          label={accessGrantTexts.give[locale]}
        />
      </div>

      {granted.length > 0 && (
        <>
          <h3 className="mt-6 mb-1 text-sm font-semibold text-(--theme-elevation-600)">
            {texts.generalRights[locale]}
          </h3>
          <ul className="m-0 list-none p-0 text-sm">
            {granted.map((capability) => (
              <li key={capability} className="flex items-center gap-2 py-0.5">
                <CheckIcon className="size-4 shrink-0" aria-hidden />
                {capabilityLabels[capability][locale]}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-6 mb-1 text-sm font-semibold text-(--theme-elevation-600)">
        {texts.collectionRights[locale]}
      </h3>
      {!areas.some((area) => isReached(area)) && <p className="m-0">{texts.noAccess[locale]}</p>}
      {areas
        .filter((area) => isReached(area))
        .map((area) => (
          <AreaRights
            key={area.key}
            area={area}
            rights={rightsOf(area)}
            ceilings={area.entries.map((entry) => entry.ceiling)}
            locale={locale}
          />
        ))}
      <AreasWithoutAccess areas={areas.filter((area) => !isReached(area))} locale={locale} />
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
    <div className="grid gap-8 md:grid-cols-[15rem_1fr]">
      <nav aria-label={texts.tabGroups[locale]}>
        <ul className="m-0 flex list-none flex-wrap gap-1 p-0 md:flex-col">
          {columns.map((column) => {
            const isSelected = column.groupId === selected.groupId;
            return (
              <li key={column.groupId}>
                <Link
                  href={accessOverviewGroupHref(adminRoute, column.groupId)}
                  aria-current={isSelected ? 'page' : undefined}
                  className={cn(
                    'block rounded-sm px-3 py-2 no-underline hover:bg-(--theme-elevation-50)',
                    { 'bg-(--theme-elevation-100) font-semibold': isSelected },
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
