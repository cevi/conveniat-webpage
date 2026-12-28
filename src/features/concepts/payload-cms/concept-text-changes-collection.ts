import { authorshipFields } from '@/features/concepts/payload-cms/authorship-fields';
import { noAccess } from '@/features/concepts/payload-cms/concept-access';
import type { CollectionConfig } from 'payload';

/**
 * How the published text of the concept pages changed: one document per topic and person, with the
 * text before and after. What somebody types in one go is one change. Written by
 * `concept-text.ts` and by publishing; the page shows it as its history.
 */
export const ConceptTextChangesCollection: CollectionConfig = {
  slug: 'concept-text-changes',
  typescript: { interface: 'ConceptTextChange' },
  labels: {
    singular: {
      en: 'Concept text change',
      de: 'Konzept-Textänderung',
      fr: 'Modification du texte',
    },
    plural: {
      en: 'Concept text changes',
      de: 'Konzept-Textänderungen',
      fr: 'Modifications du texte',
    },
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
    // the key of the topic
    { name: 'topic', type: 'text', required: true },
    // empty for a topic that is new or gone
    { name: 'before', type: 'textarea' },
    { name: 'after', type: 'textarea' },
    ...authorshipFields,
  ],
};
