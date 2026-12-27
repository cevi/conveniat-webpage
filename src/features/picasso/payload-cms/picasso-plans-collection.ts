import {
  PICASSO_PHASE_OPTIONS,
  picassoAccess,
  picassoAdminGroup,
} from '@/features/picasso/payload-cms/picasso-fields';
import type { CollectionConfig } from 'payload';

/**
 * Picasso plans: each plan holds camp metadata, the hourly grid window, and the ordered list of
 * setup, camp and teardown days. Individual schedule blocks live in `picasso-blocks` and link
 * back here so editors can also filter, inspect or edit single blocks in the Payload list view.
 */
export const PicassoPlansCollection: CollectionConfig = {
  slug: 'picasso-plans',
  labels: {
    singular: { de: 'Picasso-Plan', en: 'Picasso plan', fr: 'Plan Picasso' },
    plural: { de: 'Picasso-Pläne', en: 'Picasso plans', fr: 'Plans Picasso' },
  },
  admin: {
    group: picassoAdminGroup,
    useAsTitle: 'name',
    defaultColumns: ['name', 'location', 'updatedAt'],
    description: {
      de: 'Aufbau-, Lager- und Abbaupläne. Am schnellsten visuell bearbeitet im Picasso-Planer.',
      en: 'Setup, camp and teardown schedules. Fastest to edit visually in the Picasso Planner.',
      fr: 'Plans de montage, camp et démontage. Plus rapides à éditer dans le Planificateur Picasso.',
    },
  },
  defaultSort: '-updatedAt',
  access: picassoAccess,
  fields: [
    {
      name: 'name',
      label: { de: 'Plan-Name', en: 'Plan name', fr: 'Nom du plan' },
      type: 'text',
      required: true,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'location',
          label: { de: 'Lagerort', en: 'Camp location', fr: 'Lieu du camp' },
          type: 'text',
          defaultValue: 'Ulrichen / Obergoms (VS)',
          admin: { width: '50%' },
        },
        {
          name: 'startHour',
          label: { de: 'Start-Stunde', en: 'Start hour', fr: 'Heure de début' },
          type: 'number',
          required: true,
          defaultValue: 7,
          min: 0,
          max: 23,
          admin: { width: '16%' },
        },
        {
          name: 'endHour',
          label: { de: 'End-Stunde', en: 'End hour', fr: 'Heure de fin' },
          type: 'number',
          required: true,
          defaultValue: 22,
          min: 1,
          max: 24,
          admin: { width: '16%' },
        },
        {
          name: 'defaultStaffPerBlock',
          label: { de: 'Standard-Personal', en: 'Default staff', fr: 'Personnel par défaut' },
          type: 'number',
          required: true,
          defaultValue: 4,
          min: 0,
          admin: { width: '18%' },
        },
      ],
    },
    {
      name: 'description',
      label: { de: 'Beschreibung', en: 'Description', fr: 'Description' },
      type: 'textarea',
    },
    {
      name: 'days',
      label: { de: 'Lagertage', en: 'Camp days', fr: 'Jours du camp' },
      type: 'array',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'dayId',
              label: { de: 'Tag-ID', en: 'Day ID', fr: 'ID du jour' },
              type: 'text',
              required: true,
              admin: { width: '25%' },
            },
            {
              name: 'date',
              label: { de: 'Datum (YYYY-MM-DD)', en: 'Date (YYYY-MM-DD)', fr: 'Date (AAAA-MM-JJ)' },
              type: 'text',
              required: true,
              admin: { width: '25%' },
            },
            {
              name: 'label',
              label: { de: 'Bezeichnung', en: 'Label', fr: 'Libellé' },
              type: 'text',
              required: true,
              admin: { width: '25%' },
            },
            {
              name: 'phase',
              label: { de: 'Phase', en: 'Phase', fr: 'Phase' },
              type: 'select',
              required: true,
              defaultValue: 'lager',
              options: PICASSO_PHASE_OPTIONS,
              admin: { width: '25%' },
            },
          ],
        },
        {
          name: 'notes',
          label: { de: 'Tagesnotiz', en: 'Day note', fr: 'Note du jour' },
          type: 'text',
        },
      ],
    },
  ],
};
