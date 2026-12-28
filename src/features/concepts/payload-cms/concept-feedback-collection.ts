import { MAX_ENTRY_LENGTH } from '@/features/concepts/constants';
import { noAccess } from '@/features/concepts/payload-cms/concept-access';
import type { CollectionConfig } from 'payload';

/**
 * The answers and comments on the concept pages, one document per entry, so that two people who
 * answer at the same moment never overwrite each other. Written through tRPC and the MCP tools.
 */
export const ConceptFeedbackCollection: CollectionConfig = {
  slug: 'concept-feedback',
  typescript: { interface: 'ConceptFeedbackEntry' },
  labels: {
    singular: { en: 'Concept answer', de: 'Konzept-Antwort', fr: 'Réponse au concept' },
    plural: { en: 'Concept answers', de: 'Konzept-Antworten', fr: 'Réponses au concept' },
  },
  admin: { hidden: true },
  access: noAccess,
  fields: [
    {
      name: 'page',
      type: 'relationship',
      relationTo: 'concept-pages',
      required: true,
      index: true,
    },
    {
      name: 'item',
      type: 'relationship',
      relationTo: 'concept-items',
      required: true,
      index: true,
    },
    { name: 'text', type: 'textarea', required: true, maxLength: MAX_ENTRY_LENGTH },
    // none for a guest
    { name: 'author', type: 'relationship', relationTo: 'users' },
    // as it was when the entry was written, since the person may be gone by the time it is read
    { name: 'authorName', type: 'text', required: true },
    // written by Claude through the author's key
    { name: 'viaMcp', type: 'checkbox' },
    { name: 'guestLink', type: 'relationship', relationTo: 'concept-guest-links' },
    // hash of the secret in the guest's browser
    { name: 'guestId', type: 'text' },
    { name: 'editedAt', type: 'date' },
  ],
};
