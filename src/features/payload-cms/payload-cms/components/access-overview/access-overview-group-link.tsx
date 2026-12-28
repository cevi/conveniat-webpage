import {
  ACCESS_OVERVIEW_GROUP_PARAMETER,
  ACCESS_OVERVIEW_TAB_PARAMETER,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import Link from 'next/link';
import type React from 'react';

/** A Cevi.DB group as the overview names it. */
export interface OverviewGroup {
  id: number;
  name: string;
  /** Its roles in words. */
  roles: string;
  /** What it opens beside the admin panel's entries. */
  generalRights: string[];
}

/** The page of one group within the access overview. */
export const accessOverviewGroupHref = (adminRoute: string, groupId: number): string =>
  `${adminRoute}/access-overview?${ACCESS_OVERVIEW_TAB_PARAMETER}=groups&${ACCESS_OVERVIEW_GROUP_PARAMETER}=${groupId}`;

/** A Cevi.DB group as a small tag that opens its page, with what limits the right behind it. */
export const AccessOverviewGroupLink: React.FC<{
  group: OverviewGroup;
  adminRoute: string;
  note?: string;
}> = ({ group, adminRoute, note = '' }) => (
  <Link
    href={accessOverviewGroupHref(adminRoute, group.id)}
    title={`${group.id} · ${group.roles}`}
    className="inline-flex flex-wrap items-center gap-x-1.5 rounded-sm border border-(--theme-elevation-150) bg-(--theme-elevation-50) px-2 py-0.5 text-xs font-medium no-underline hover:border-(--theme-elevation-500)"
  >
    {group.name}
    {note !== '' && <span className="font-normal text-(--theme-elevation-600)">{note}</span>}
  </Link>
);
