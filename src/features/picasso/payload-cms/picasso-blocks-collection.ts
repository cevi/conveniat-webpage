import {
  PICASSO_CATEGORY_OPTIONS,
  PICASSO_PHASE_OPTIONS,
  PICASSO_STATUS_OPTIONS,
  picassoAccess,
  picassoAdminGroup,
} from '@/features/picasso/payload-cms/picasso-fields';
import type { CollectionConfig } from 'payload';

/**
 * Individual blocks of a Picasso plan. Stored as separate documents in MongoDB so every block
 * can be saved atomically, queried by plan/day, and edited directly in Payload's list view as
 * well as in the visual Picasso-Planer.
 */
export const PicassoBlocksCollection: CollectionConfig = {
  slug: 'picasso-blocks',
  labels: {
    singular: { de: 'Picasso-Block', en: 'Picasso block', fr: 'Bloc Picasso' },
    plural: { de: 'Picasso-Blöcke', en: 'Picasso blocks', fr: 'Blocs Picasso' },
  },
  admin: {
    group: picassoAdminGroup,
    useAsTitle: 'title',
    defaultColumns: [
      'title',
      'plan',
      'dayDate',
      'startTime',
      'endTime',
      'requiredStaff',
      'responsiblePerson',
      'status',
    ],
    description: {
      de: 'Einzelne Einsatz- und Programmblöcke eines Picasso-Plans.',
      en: 'Individual work and programme blocks of a Picasso plan.',
      fr: 'Blocs individuels d’un plan Picasso.',
    },
  },
  defaultSort: 'dayDate',
  access: picassoAccess,
  fields: [
    {
      name: 'plan',
      label: { de: 'Picasso-Plan', en: 'Picasso plan', fr: 'Plan Picasso' },
      type: 'relationship',
      relationTo: 'picasso-plans',
      required: true,
      index: true,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'title',
          label: { de: 'Titel / Aktivität', en: 'Title / Activity', fr: 'Titre / Activité' },
          type: 'text',
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'dayId',
          label: { de: 'Tag-ID', en: 'Day ID', fr: 'ID du jour' },
          type: 'text',
          required: true,
          index: true,
          admin: { width: '25%' },
        },
        {
          name: 'dayDate',
          label: { de: 'Datum', en: 'Date', fr: 'Date' },
          type: 'text',
          index: true,
          admin: { width: '25%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'startTime',
          label: {
            de: 'Startzeit (HH:MM)',
            en: 'Start time (HH:MM)',
            fr: 'Heure de début (HH:MM)',
          },
          type: 'text',
          required: true,
          defaultValue: '08:30',
          admin: { width: '20%' },
        },
        {
          name: 'endTime',
          label: { de: 'Endzeit (HH:MM)', en: 'End time (HH:MM)', fr: 'Heure de fin (HH:MM)' },
          type: 'text',
          required: true,
          defaultValue: '11:30',
          admin: { width: '20%' },
        },
        {
          name: 'phase',
          label: { de: 'Phase', en: 'Phase', fr: 'Phase' },
          type: 'select',
          required: true,
          defaultValue: 'lager',
          options: PICASSO_PHASE_OPTIONS,
          admin: { width: '20%' },
        },
        {
          name: 'category',
          label: { de: 'Kategorie', en: 'Category', fr: 'Catégorie' },
          type: 'select',
          required: true,
          defaultValue: 'bau',
          options: PICASSO_CATEGORY_OPTIONS,
          admin: { width: '20%' },
        },
        {
          name: 'status',
          label: { de: 'Status', en: 'Status', fr: 'Statut' },
          type: 'select',
          required: true,
          defaultValue: 'geplant',
          options: PICASSO_STATUS_OPTIONS,
          admin: { width: '20%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'requiredStaff',
          label: { de: 'Personalbedarf', en: 'Required staff', fr: 'Personnel requis' },
          type: 'number',
          required: true,
          defaultValue: 4,
          min: 0,
          admin: { width: '20%' },
        },
        {
          name: 'responsiblePerson',
          label: { de: 'Verantwortliche Person', en: 'Responsible person', fr: 'Responsable' },
          type: 'text',
          admin: { width: '35%' },
        },
        {
          name: 'location',
          label: { de: 'Ort / Sektor', en: 'Location / Sector', fr: 'Lieu / Secteur' },
          type: 'text',
          admin: { width: '30%' },
        },
        {
          name: 'color',
          label: { de: 'Farbe (Hex)', en: 'Color (Hex)', fr: 'Couleur (Hex)' },
          type: 'text',
          required: true,
          defaultValue: '#47564c',
          admin: { width: '15%' },
        },
      ],
    },
    {
      name: 'locationCoordinates',
      label: {
        de: 'Kartenpunkt (WGS84)',
        en: 'Map point (WGS84)',
        fr: 'Point sur la carte (WGS84)',
      },
      type: 'group',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'latitude',
              label: { de: 'Breitengrad (Lat)', en: 'Latitude', fr: 'Latitude' },
              type: 'number',
              admin: { width: '50%' },
            },
            {
              name: 'longitude',
              label: { de: 'Längengrad (Lng)', en: 'Longitude', fr: 'Longitude' },
              type: 'number',
              admin: { width: '50%' },
            },
          ],
        },
      ],
    },
    {
      name: 'description',
      label: { de: 'Beschreibung', en: 'Description', fr: 'Description' },
      type: 'textarea',
    },
    {
      name: 'notes',
      label: { de: 'Interne Notizen', en: 'Internal notes', fr: 'Notes internes' },
      type: 'textarea',
    },
    {
      name: 'materials',
      label: { de: 'Benötigtes Material', en: 'Required material', fr: 'Matériel requis' },
      type: 'array',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'name',
              label: { de: 'Material / Artikel', en: 'Material / Item', fr: 'Matériel / Article' },
              type: 'text',
              required: true,
              admin: { width: '40%' },
            },
            {
              name: 'quantity',
              label: { de: 'Menge', en: 'Quantity', fr: 'Quantité' },
              type: 'number',
              required: true,
              defaultValue: 1,
              min: 0,
              admin: { width: '18%' },
            },
            {
              name: 'unit',
              label: { de: 'Einheit', en: 'Unit', fr: 'Unité' },
              type: 'text',
              required: true,
              defaultValue: 'Stk.',
              admin: { width: '18%' },
            },
            {
              name: 'notes',
              label: { de: 'Bemerkung', en: 'Notes', fr: 'Remarque' },
              type: 'text',
              admin: { width: '24%' },
            },
          ],
        },
      ],
    },
  ],
};
