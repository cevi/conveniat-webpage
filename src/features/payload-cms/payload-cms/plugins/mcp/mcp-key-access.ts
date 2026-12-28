import {
  canOpenAdminPanel,
  hasAccessToThisHelper,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { Access, CollectionConfig } from 'payload';

const isFullAdmin = hasAccessToThisHelper({ requiredRoles: [Roles.FullAdmin] });

/** A full admin gets every key, everybody else in the admin panel only their own. */
const ownKeys: Access = ({ req }) => {
  if (isFullAdmin({ req })) return true;
  if (!req.user || !canOpenAdminPanel({ req })) return false;
  return { user: { equals: req.user.id } };
};

/**
 * Who may manage MCP keys: whoever can open the admin panel, their own.
 *
 * A key acts as the person who created it and is checked against their rights on every call, so
 * it opens nothing they cannot do in the admin panel. The plugin sets the owner and lets nobody
 * choose or change it, which is what makes `create` safe.
 */
export const mcpKeyAccess: NonNullable<CollectionConfig['access']> = {
  read: ownKeys,
  create: ({ req }) => canOpenAdminPanel({ req }),
  update: ownKeys,
  delete: ownKeys,
  unlock: isFullAdmin,
};
