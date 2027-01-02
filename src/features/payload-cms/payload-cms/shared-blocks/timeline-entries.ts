import type { Block } from 'payload';

export const timelineEntries: Block = {
  slug: 'timelineEntries',
  interfaceName: 'timelineEntries',

  imageURL: '/admin-block-images/timeline-entries-block.png',
  imageAltText: 'Timeline block',

  labels: {
    singular: { de: 'Zeitstrahl', en: 'Timeline', fr: 'Chronologie' },
    plural: { de: 'Zeitstrahlen', en: 'Timelines', fr: 'Chronologies' },
  },

  fields: [
    {
      name: 'timelineEntryCategories',
      label: {
        de: 'Zeitstrahl-Kategorien',
        en: 'Timeline Categories',
        fr: 'Catégories de la chronologie',
      },
      relationTo: 'timelineCategory',
      admin: {
        appearance: 'select',
      },
      type: 'relationship',
      hasMany: true,
    },
  ],
};
