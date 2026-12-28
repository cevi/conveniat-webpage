import { noAccess } from '@/features/concepts/payload-cms/concept-access';
import type { CollectionConfig } from 'payload';

/**
 * What people respond to on a concept page: its questions, its tasks, and the spots on its
 * pictures and passages of its text somebody commented on. A question or task gets its document when it is first published
 * and keeps it for good, with its number, however the text around it changes. The text itself
 * stays in `concept-pages`, the answers are in `concept-feedback`.
 */
export const ConceptItemsCollection: CollectionConfig = {
  slug: 'concept-items',
  labels: {
    singular: { en: 'Concept item', de: 'Konzept-Punkt', fr: 'Point du concept' },
    plural: { en: 'Concept items', de: 'Konzept-Punkte', fr: 'Points du concept' },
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
    { name: 'kind', type: 'select', required: true, options: ['question', 'task', 'pin'] },
    // the key from the text; for a comment on a picture the name of the picture, for one on a
    // passage `text:` with its topic, which no picture can be called
    { name: 'key', type: 'text', required: true },
    // a question counts within its page, a comment within its page
    { name: 'number', type: 'number' },
    // the page with what makes the item one of a kind, so that two requests never create it twice
    { name: 'uid', type: 'text', required: true, unique: true },
    // the page with the number, so that two items never get the same one
    { name: 'numberUid', type: 'text', required: true, unique: true },
    // a comment on a picture: where it is, in percent, and under which topic
    { name: 'x', type: 'number' },
    { name: 'y', type: 'number' },
    { name: 'topic', type: 'text' },
    // a comment on a passage: the words it is about and the letters before them, see `passage.ts`
    { name: 'quote', type: 'textarea' },
    { name: 'before', type: 'text' },
    // a task that is done, a question or a comment that is "geklärt"
    { name: 'closedAt', type: 'date' },
    { name: 'closedBy', type: 'relationship', relationTo: 'users' },
    { name: 'closedByName', type: 'text' },
    { name: 'closedViaMcp', type: 'checkbox' },
  ],
};
