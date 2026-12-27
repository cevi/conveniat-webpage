import { AccessAreaRights } from '@/features/payload-cms/payload-cms/components/access-overview/access-area-rights';
import { AccessOverviewGroupLink } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import { AccessOverviewUserPicker } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-user-picker';
import {
  FactRow,
  FactsPanel,
} from '@/features/payload-cms/payload-cms/components/shared/facts-panel';
import { InfoHint } from '@/features/payload-cms/payload-cms/components/shared/info-hint';
import { highestLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import type {
  AccessOperation,
  EntityAccess,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { findGrantingGroupIds } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { AccessOverviewAppRights } from '@/features/payload-cms/payload-cms/views/access-overview-app-rights';
import type { OverviewArea } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import { toEntryRights } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import type {
  Capability,
  GroupColumn,
  Person,
} from '@/features/payload-cms/payload-cms/views/access-overview-data';
import { AreasWithoutAccess } from '@/features/payload-cms/payload-cms/views/access-overview-groups';
import type { OverviewPageData } from '@/features/payload-cms/payload-cms/views/access-overview-page-data';
import {
  capabilityLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import { cn } from '@/utils/tailwindcss-override';
import { CheckIcon, XIcon } from 'lucide-react';
import type { PayloadRequest } from 'payload';
import type React from 'react';

/**
 * Why the person holds a right: the groups of theirs that grant it. Without one, the right comes
 * from who the person is, like a page that names them, and not from a group.
 */
const Reason: React.FC<{ data: OverviewPageData; groupIds: number[] }> = ({ data, groupIds }) => {
  const { adminRoute, groups, locale } = data;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs text-(--theme-elevation-600)">
      {groupIds.length === 0 ? texts.personal[locale] : texts.via[locale]}
      {groups
        .filter((group) => groupIds.includes(group.id))
        .map((group) => (
          <AccessOverviewGroupLink key={group.id} group={group} adminRoute={adminRoute} />
        ))}
    </span>
  );
};

/** The person's groups that hold a role, and how many hold none. */
const PersonGroups: React.FC<{
  data: OverviewPageData;
  person: Person;
  memberColumns: GroupColumn[];
}> = ({ data, person, memberColumns }) => {
  const { adminRoute, groups, locale } = data;
  const withoutRole = person.groups.length - memberColumns.length;
  return (
    <>
      {memberColumns.length === 0 ? (
        texts.noGroupWithRole[locale]
      ) : (
        <span className="flex flex-wrap items-center gap-1.5">
          {groups
            .filter((group) => memberColumns.some((column) => column.groupId === group.id))
            .map((group) => (
              <AccessOverviewGroupLink
                key={group.id}
                group={group}
                adminRoute={adminRoute}
                note={group.roles}
              />
            ))}
        </span>
      )}
      {withoutRole > 0 && (
        <p className="mt-1 mb-0 text-xs text-(--theme-elevation-600)">
          + {withoutRole} {withoutRole === 1 ? texts.otherGroup[locale] : texts.otherGroups[locale]}
        </p>
      )}
    </>
  );
};

/** The groups of the person that grant a general right; none when everyone has it. */
const findCapabilityGroupIds = (
  capability: Capability,
  data: OverviewPageData,
  memberColumns: GroupColumn[],
): number[] =>
  data.everyone.capabilities[capability]
    ? []
    : memberColumns
        .filter((column) => column.access.capabilities[capability])
        .map((column) => column.groupId);

/** The general rights as a checklist, each with the group it comes from. */
const GeneralRights: React.FC<{
  data: OverviewPageData;
  person: Person;
  memberColumns: GroupColumn[];
}> = ({ data, person, memberColumns }) => {
  const { capabilities, locale } = data;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {capabilities.map((capability) => {
        const isGranted = person.access.capabilities[capability];
        const Icon = isGranted ? CheckIcon : XIcon;
        return (
          <li key={capability} className="flex flex-wrap items-center gap-2">
            <Icon
              className={cn('size-4', { 'opacity-30': !isGranted })}
              aria-label={isGranted ? texts.may[locale] : texts.mayNot[locale]}
            />
            <span className={cn({ 'text-(--theme-elevation-600)': !isGranted })}>
              {capabilityLabels[capability][locale]}
            </span>
            {isGranted && (
              <Reason
                data={data}
                groupIds={findCapabilityGroupIds(capability, data, memberColumns)}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
};

/** The tab that answers what one person may do, and through which of their groups. */
export const AccessOverviewPerson: React.FC<{
  data: OverviewPageData;
  person: Person;
  isSelf: boolean;
  apiRoute: string;
  req: PayloadRequest;
}> = ({ data, person, isSelf, apiRoute, req }) => {
  const { adminRoute, areas, columns, entities, everyone, locale } = data;
  const memberColumns = columns.filter((column) =>
    person.groups.some((group) => group.id === column.groupId),
  );
  const indexOfEntry = new Map(
    entities.map((entity, index) => [`${entity.type}/${entity.slug}`, index]),
  );

  const reached = areas.map((area) => {
    const entries = area.entries.map((entry) => {
      const index = indexOfEntry.get(entry.key) as number;
      const access = person.access.entities[index] as EntityAccess;
      const everyoneAccess = everyone.entities[index] as EntityAccess;
      const memberAccess = memberColumns.map((column) => ({
        groupId: column.groupId,
        access: column.access.entities[index] as EntityAccess,
      }));
      const rights = toEntryRights(access, everyoneAccess, locale);
      const groupIds = (Object.keys(access.operations) as AccessOperation[]).flatMap((operation) =>
        findGrantingGroupIds(operation, memberAccess, everyoneAccess),
      );
      return {
        rights,
        ceiling: highestLevel([entry.ceiling, rights.level]),
        groupIds: rights.level === undefined ? [] : [...new Set(groupIds)],
      };
    });
    return { area, entries, isReached: entries.some(({ rights }) => rights.level !== undefined) };
  });
  const withoutAccess: OverviewArea[] = reached
    .filter(({ isReached }) => !isReached)
    .map(({ area }) => area);
  const openToEveryone = areas
    .flatMap((area) => area.entries)
    .filter((entry) => entry.everyoneRights !== '');

  return (
    <>
      <div className="max-w-3xl">
        <AccessOverviewUserPicker
          apiRoute={apiRoute}
          selected={{
            id: person.id,
            label: isSelf ? `${person.label} (${texts.you[locale]})` : person.label,
          }}
          placeholder={texts.pickerPlaceholder[locale]}
          noResults={texts.pickerNoResults[locale]}
          searchFailed={texts.pickerSearchFailed[locale]}
        />
      </div>
      <div className="mt-6">
        <FactsPanel>
          <FactRow
            label={texts.groupsWithRole[locale]}
            hint={<InfoHint locale={locale}>{texts.lastSync[locale]}</InfoHint>}
          >
            <PersonGroups data={data} person={person} memberColumns={memberColumns} />
          </FactRow>
          {person.hofDashboardHoefe.length > 0 && (
            <FactRow label={texts.hofDashboardOf[locale]}>
              {person.hofDashboardHoefe.join(', ')}
            </FactRow>
          )}
          <FactRow label={texts.generalRights[locale]}>
            <GeneralRights data={data} person={person} memberColumns={memberColumns} />
          </FactRow>
        </FactsPanel>
      </div>

      <h2 className="mt-7 mb-2 text-base font-semibold">{texts.rights[locale]}</h2>
      <div className="flex flex-col gap-2">
        {reached
          .filter(({ isReached }) => isReached)
          .map(({ area, entries }) => (
            <AccessAreaRights
              key={area.key}
              area={area}
              rows={entries.map((entry, position) => ({
                rights: entry.rights,
                ceiling: entry.ceiling,
                origin: (
                  <Reason key={area.entries[position]?.key} data={data} groupIds={entry.groupIds} />
                ),
              }))}
              originLabel={texts.reason[locale]}
              reason={<Reason data={data} groupIds={entries.flatMap((entry) => entry.groupIds)} />}
              locale={locale}
            />
          ))}
        <AccessOverviewAppRights
          personId={person.id}
          zentraleReason={
            person.access.capabilities.forumZentrale ? (
              <Reason
                data={data}
                groupIds={findCapabilityGroupIds('forumZentrale', data, memberColumns)}
              />
            ) : undefined
          }
          adminRoute={adminRoute}
          locale={locale}
          req={req}
        />
      </div>
      <AreasWithoutAccess areas={withoutAccess} locale={locale} />

      <details className="mt-6">
        <summary className="cursor-pointer text-sm font-semibold">
          {texts.everyoneMay[locale]} ({openToEveryone.length})
        </summary>
        <ul className="m-0 mt-2 list-none p-0 text-sm">
          {openToEveryone.map((entry) => (
            <li key={entry.key} className="grid gap-x-6 py-1 md:grid-cols-[17rem_1fr]">
              <span>{entry.label}</span>
              <span className="text-(--theme-elevation-600)">{entry.everyoneRights}</span>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
};
