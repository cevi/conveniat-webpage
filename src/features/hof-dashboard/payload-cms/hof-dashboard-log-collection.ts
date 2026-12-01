import { HOF_LOG_ACTIONS } from '@/features/hof-dashboard/constants';
import type { CollectionConfig } from 'payload';

/**
 * What was done around the Hof dashboard that no document keeps by itself: what a Hof took back,
 * answers edited afterwards, changed forms and settings, and exports. Who handed something in and
 * every answer of the Ressort stay on the submission (hofReviewLog) until it is deleted, which
 * keeps them here; the dashboard's Protokoll reads both. Kept for good, and only ever added to, by the hooks in hof-log-hooks.ts and the export. The names are
 * kept as they were, since a Hof, a form or a user may be gone by the time it is read.
 */
export const HofDashboardLogCollection: CollectionConfig = {
  slug: 'hof-dashboard-log',
  typescript: { interface: 'HofDashboardLogEntry' },
  labels: {
    singular: { en: 'Hof dashboard log', de: 'Hof-Dashboard Protokoll', fr: 'Journal des Hofs' },
    plural: { en: 'Hof dashboard log', de: 'Hof-Dashboard Protokoll', fr: 'Journal des Hofs' },
  },
  admin: { hidden: true },
  access: {
    read: () => false,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    {
      name: 'action',
      type: 'select',
      required: true,
      options: HOF_LOG_ACTIONS.map((action) => ({ value: action, label: action })),
    },
    { name: 'actor', type: 'relationship', relationTo: 'users' },
    { name: 'actorName', type: 'text' },
    { name: 'hof', type: 'relationship', relationTo: 'hoefe', index: true },
    { name: 'hofName', type: 'text' },
    { name: 'form', type: 'relationship', relationTo: 'forms' },
    { name: 'formTitle', type: 'text' },
    { name: 'submission', type: 'text' },
    // the hofReviewLog of a submission that was deleted
    { name: 'reviews', type: 'json' },
    {
      name: 'changes',
      type: 'array',
      fields: [
        { name: 'field', type: 'text', required: true },
        // the row of a list it is about, such as the title of a deadline
        { name: 'label', type: 'text' },
        { name: 'from', type: 'textarea' },
        { name: 'to', type: 'textarea' },
      ],
    },
  ],
};
