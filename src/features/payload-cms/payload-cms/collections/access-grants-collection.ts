import {
  findGrantGroupHandler,
  giveAccessGrantsHandler,
  removeAccessGrantHandler,
} from '@/features/payload-cms/payload-cms/endpoints/access-grant-endpoints';
import { ACCESS_LEVELS } from '@/features/payload-cms/payload-cms/utils/access-levels';
import type { CollectionConfig } from 'payload';

/**
 * The rights the full admins give a Cevi.DB group in `/admin/access-overview`, on top of the
 * roles from the environment: one document per group and target. Written only by its own
 * endpoints, which check the target, log the change and tell every full admin; see
 * `access-rules/access-grants.ts` for how the rules read them.
 */
export const AccessGrantsCollection: CollectionConfig = {
  slug: 'access-grants',
  labels: {
    singular: { en: 'Access right', de: 'Zugriffsrecht', fr: "Droit d'accès" },
    plural: { en: 'Access rights', de: 'Zugriffsrechte', fr: "Droits d'accès" },
  },
  admin: { hidden: true },
  access: {
    read: () => false,
    create: () => false,
    update: () => false,
    delete: () => false,
    readVersions: () => false,
  },
  endpoints: [
    { path: '/group/:groupId', method: 'get', handler: findGrantGroupHandler },
    { path: '/give', method: 'post', handler: giveAccessGrantsHandler },
    { path: '/remove/:id', method: 'post', handler: removeAccessGrantHandler },
  ],
  indexes: [{ fields: ['groupId', 'target'], unique: true }],
  fields: [
    { name: 'groupId', type: 'number', required: true },
    // as Cevi.DB named the group when the right was given
    { name: 'groupName', type: 'text', required: true },
    // `collections/<slug>`, `globals/<slug>` or `role/<role>`
    { name: 'target', type: 'text', required: true },
    // none for a role
    { name: 'level', type: 'select', options: [...ACCESS_LEVELS] },
    { name: 'grantedBy', type: 'relationship', relationTo: 'users' },
  ],
};
