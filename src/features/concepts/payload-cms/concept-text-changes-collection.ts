import { authorshipFields } from '@/features/concepts/payload-cms/authorship-fields';
import { noAccess } from '@/features/concepts/payload-cms/concept-access';
import type { CollectionConfig } from 'payload';

/**
 * How the published pages changed: one document per topic and person, with the text before and
 * after. What somebody types in one go is one change. A document without a topic holds the title of
 * the page and the order of its topics instead. Written by `concept-text.ts` and by publishing;
 * `concept-history.ts` puts the page together from it as it was at any time.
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
    // the key of the topic; none for a change of the title or of the list of topics
    { name: 'topic', type: 'text' },
    // empty for a topic that is new or gone
    { name: 'before', type: 'textarea' },
    { name: 'after', type: 'textarea' },
    // every single save that makes up the change, see `TextStep`
    { name: 'steps', type: 'json' },
    // the title and the topics before and after, see `OutlineChange`
    { name: 'outline', type: 'json' },
    // for a state that was brought back: from when it is
    { name: 'restoredFrom', type: 'date' },
    ...authorshipFields,
  ],
};
