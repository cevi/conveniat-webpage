import { noAccess } from '@/features/concepts/payload-cms/concept-access';
import {
  createGuestLinkHandler,
  listGuestLinksHandler,
  revokeGuestLinkHandler,
} from '@/features/concepts/payload-cms/concept-guest-link-endpoints';
import type { CollectionConfig } from 'payload';

/**
 * The links that let people without a login read and answer one concept page. The secret of a
 * link is shown once and stored as a hash only. Reachable through its own endpoints alone, which
 * are for full admins and put every new and every revoked link in the audit log.
 */
export const ConceptGuestLinksCollection: CollectionConfig = {
  slug: 'concept-guest-links',
  labels: {
    singular: { en: 'Guest link', de: 'Gast-Link', fr: 'Lien invité' },
    plural: { en: 'Guest links', de: 'Gast-Links', fr: 'Liens invités' },
  },
  admin: { hidden: true },
  access: noAccess,
  endpoints: [
    { path: '/page/:pageId', method: 'get', handler: listGuestLinksHandler },
    { path: '/page/:pageId', method: 'post', handler: createGuestLinkHandler },
    { path: '/revoke/:id', method: 'post', handler: revokeGuestLinkHandler },
  ],
  fields: [
    {
      name: 'page',
      type: 'relationship',
      relationTo: 'concept-pages',
      required: true,
      index: true,
    },
    { name: 'label', type: 'text', required: true },
    { name: 'tokenHash', type: 'text', required: true, unique: true },
    { name: 'expiresAt', type: 'date', required: true },
    // whether its guests see what others wrote
    { name: 'showAnswers', type: 'checkbox', required: true },
    { name: 'createdBy', type: 'relationship', relationTo: 'users' },
    { name: 'revokedAt', type: 'date' },
    { name: 'lastUsedAt', type: 'date' },
  ],
};
