import { getGrantedLevel } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  getRoleGroupIds,
  getUserGroups,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import { reachesLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import type { Access, ClientUser, CollectionConfig, GlobalConfig, TypedUser } from 'payload';
import { isolateObjectProperty } from 'payload';

/** The level a group needs on an entry for each operation. */
const OPERATION_LEVELS = {
  read: 'view',
  readVersions: 'view',
  update: 'edit',
  create: 'manage',
  delete: 'manage',
} as const satisfies Record<string, AccessLevel>;

/**
 * What no right given in the admin panel opens. Most hold a credential that acts
 * as somebody else: the MCP keys as the person they belong to, the Cevi.DB session as whoever
 * signed it in, and the sent mails, whose links approve a form submission without a login. The stored
 * exports and imports are here because their files hold the emails and groups of users, which nothing
 * in their name says to whoever gives the right.
 * The concept pages are written by full admins alone, who also hand out their guest links.
 * The page of the emergency alerts follows the roles alone, because the alerts on it do.
 */
const NEVER_GRANTED = new Set([
  'collections/concept-images',
  'collections/concept-pages',
  'collections/exports',
  'collections/imports',
  'collections/outgoing-emails',
  'collections/payload-mcp-api-keys',
  'globals/alert-management',
  'globals/registration-management',
]);

type User = ClientUser | TypedUser | null | undefined;

const groupIdsOf = (user: User): number[] => getUserGroups(user).map((group) => group.id);

/** The same person, in the groups of every role as well. */
const withEveryRole = <T extends User>(user: T): T => ({
  ...user,
  groups: [
    ...getUserGroups(user),
    ...Object.values(Roles).flatMap((role) => getRoleGroupIds(role).map((id) => ({ id }))),
  ],
});

/**
 * Lets the groups that were given a level on an entry through its rule. The rule is asked again as
 * if the person held every role, so a right never opens what no role opens: a user is still not
 * created by hand, and an area that is switched off stays closed.
 */
const withGrants =
  (rule: Access, entry: string, needed: AccessLevel): Access =>
  (args) => {
    const { user } = args.req;
    if (!reachesLevel(getGrantedLevel(groupIdsOf(user), entry), needed)) return rule(args);

    const widen = async (): Promise<Awaited<ReturnType<Access>>> => {
      const own = await rule(args);
      if (own === true) return true;
      const request = isolateObjectProperty(args.req, 'user');
      request.user = withEveryRole(user);
      const widest = await rule({ ...args, req: request });
      if (widest === false) return own;
      if (widest === true || own === false) return widest;
      return { or: [own, widest] };
    };
    return widen();
  };

type Hidden = NonNullable<NonNullable<CollectionConfig['admin']>['hidden']>;

/** Lists an entry in the sidebar of whoever was given it, unless it is hidden from every role. */
const shownToGranted = (hidden: Hidden | undefined, entry: string): Hidden | undefined => {
  if (typeof hidden !== 'function') return hidden;
  return (args) =>
    hidden(args) &&
    (getGrantedLevel(groupIdsOf(args.user), entry) === undefined ||
      hidden({ ...args, user: withEveryRole(args.user) }));
};

type Entity = Pick<CollectionConfig | GlobalConfig, 'slug' | 'custom'> & {
  access?: object;
  admin?: { hidden?: Hidden };
};

const applyToEntity = (entity: Entity, entry: string): void => {
  // `true` marks what Payload and our own code keep for themselves
  if (entity.admin?.hidden === true || NEVER_GRANTED.has(entry)) return;

  const access = { ...entity.access } as Record<string, Access | undefined>;
  for (const [operation, needed] of Object.entries(OPERATION_LEVELS)) {
    const rule = access[operation];
    if (rule !== undefined) access[operation] = withGrants(rule, entry, needed);
  }
  entity.access = access;
  const hidden = shownToGranted(entity.admin?.hidden, entry);
  if (hidden !== undefined) entity.admin = { ...entity.admin, hidden };
  entity.custom = { ...entity.custom, isGrantable: true };
};

/** Whether the full admins may give rights on a collection or global. */
export const isGrantable = (config: { custom?: Record<string, unknown> }): boolean =>
  config.custom?.['isGrantable'] === true;

/**
 * Makes every collection and global follow the rights given in the admin panel, see
 * `access-grants.ts`. Expects every operation to have its rule already.
 */
export const applyAccessGrants = (config: {
  collections?: CollectionConfig[];
  globals?: GlobalConfig[];
}): void => {
  for (const collection of config.collections ?? []) {
    applyToEntity(collection, `collections/${collection.slug}`);
  }
  for (const global of config.globals ?? []) {
    applyToEntity(global as Entity, `globals/${global.slug}`);
  }
};
