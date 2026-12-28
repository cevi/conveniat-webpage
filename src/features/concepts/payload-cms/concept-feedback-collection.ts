import { MAX_ENTRY_LENGTH } from '@/features/concepts/constants';
import { authorshipFields } from '@/features/concepts/payload-cms/authorship-fields';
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
    ...authorshipFields,
    { name: 'editedAt', type: 'date' },
    // what the entry said before it was changed, each text with when it was replaced
    {
      name: 'revisions',
      type: 'array',
      fields: [
        { name: 'text', type: 'textarea', required: true },
        { name: 'until', type: 'date', required: true },
      ],
    },
  ],
};
