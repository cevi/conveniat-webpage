import type { OverviewGroup } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import type { AdminEntity } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { OverviewArea } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import type {
  Capability,
  GroupColumn,
  SubjectAccess,
} from '@/features/payload-cms/payload-cms/views/access-overview-data';
import type { Locale } from '@/types/types';

/** A role a full admin may give, as the form lists it. */
export interface GrantableRole {
  value: string;
  label: string;
  description: string;
}

/** What every tab of the access overview needs. */
export interface OverviewPageData {
  locale: Locale;
  adminRoute: string;
  apiRoute: string;
  hitobitoUrl: string;
  entities: AdminEntity[];
  capabilities: Capability[];
  areas: OverviewArea[];
  everyone: SubjectAccess;
  /** Every Cevi.DB group with rights, with its members and rights. */
  columns: GroupColumn[];
  /** The same groups as the browser gets them. */
  groups: OverviewGroup[];
  /** The roles a full admin may give a group. */
  grantableRoles: GrantableRole[];
}
