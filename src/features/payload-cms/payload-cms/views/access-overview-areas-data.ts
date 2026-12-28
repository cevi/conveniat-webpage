import type { AdminPanelDashboardGroupKey } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import {
  AdminPanelAreas,
  AdminPanelDashboardGroups,
} from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import { getHeldLevel, highestLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import type {
  AdminEntity,
  EntityAccess,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { rankOf } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { SubjectAccess } from '@/features/payload-cms/payload-cms/views/access-overview-data';
import {
  describeRights,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';

/** What one subject may do with one entry, ready to show. */
export interface EntryRights {
  level: AccessLevel | undefined;
  onlySomeEntries: boolean;
  /** The single operations in words, what everybody may do included. */
  rights: string;
  /** Readable, but kept out of the sidebar, so reachable over the API only. */
  apiOnly: boolean;
}

/** One collection or global of an area. */
export interface OverviewEntry {
  key: string;
  label: string;
  href: string;
  /** What each group may do with it, by group id. */
  groups: Record<number, EntryRights>;
  /** What every logged-in person may do with it, in words; empty for nothing. */
  everyoneRights: string;
  /** Every logged-in person reads all of it. */
  isOpenToRead: boolean;
  /** The highest level any group holds on it. */
  ceiling: AccessLevel | undefined;
  /** A full admin may give a group rights on it. */
  isGrantable: boolean;
}

/** A sidebar group, the unit the overview sums rights up by. */
export interface OverviewArea {
  key: string;
  section: string;
  name: string;
  /** What Payload keeps for itself and never lists in the sidebar. */
  isInternal: boolean;
  entries: OverviewEntry[];
}

/** The rights of one subject on one entry, measured against every logged-in person. */
export const toEntryRights = (
  access: EntityAccess,
  everyone: EntityAccess,
  locale: Locale,
): EntryRights => {
  const held = getHeldLevel(access, everyone);
  return {
    level: held?.level,
    onlySomeEntries: held?.onlySomeEntries ?? false,
    rights: describeRights(access, locale),
    apiOnly: rankOf(access, 'read') > 0 && access.hiddenInAdmin,
  };
};

type AreaKey = AdminPanelDashboardGroupKey | 'other' | 'internal';

const areaKeyOf = (entity: AdminEntity): AreaKey => {
  if (entity.internal) return 'internal';
  return entity.groupKey ?? 'other';
};

const describeArea = (key: AreaKey, locale: Locale): Pick<OverviewArea, 'section' | 'name'> => {
  if (key === 'internal') {
    return { section: texts.internalSection[locale], name: texts.internalArea[locale] };
  }
  if (key === 'other') {
    return { section: AdminPanelAreas.backoffice[locale], name: texts.otherArea[locale] };
  }
  const { area, name } = AdminPanelDashboardGroups[key];
  return { section: AdminPanelAreas[area][locale], name: name[locale] };
};

/**
 * The areas of the admin panel in sidebar order, each with its entries and what every group may
 * do with them. Plain data, so the browser can search it.
 */
export const buildAreas = ({
  entities,
  groups,
  everyone,
  adminRoute,
  locale,
}: {
  entities: AdminEntity[];
  groups: { groupId: number; access: SubjectAccess }[];
  everyone: SubjectAccess;
  adminRoute: string;
  locale: Locale;
}): OverviewArea[] => {
  const order: AreaKey[] = [
    ...(Object.keys(AdminPanelDashboardGroups) as AdminPanelDashboardGroupKey[]),
    'other',
    'internal',
  ];

  return order
    .map((key) => ({
      key,
      ...describeArea(key, locale),
      isInternal: key === 'internal',
      entries: entities.flatMap((entity, index) => {
        if (areaKeyOf(entity) !== key) return [];
        const everyoneAccess = everyone.entities[index] as EntityAccess;
        const rights = groups.map((group): [number, EntryRights] => [
          group.groupId,
          toEntryRights(group.access.entities[index] as EntityAccess, everyoneAccess, locale),
        ]);
        return [
          {
            key: `${entity.type}/${entity.slug}`,
            label: entity.label,
            href: `${adminRoute}/${entity.type}/${entity.slug}`,
            groups: Object.fromEntries(rights),
            everyoneRights: describeRights(everyoneAccess, locale),
            isOpenToRead: everyoneAccess.operations.read === 'granted',
            ceiling: highestLevel(rights.map(([, { level }]) => level)),
            isGrantable: entity.isGrantable,
          },
        ];
      }),
    }))
    .filter((area) => area.entries.length > 0);
};

/** How much of an area a level covers: nothing to add for all of it, else the entry or a count. */
export const describeShare = (
  share: { isWhole: boolean; positions: number[] },
  labels: string[],
  locale: Locale,
): string => {
  if (share.isWhole) return '';
  const [first] = share.positions;
  return share.positions.length === 1 && first !== undefined
    ? `${texts.only[locale]} ${labels[first] ?? ''}`
    : `${share.positions.length} ${texts.of[locale]} ${labels.length}`;
};
