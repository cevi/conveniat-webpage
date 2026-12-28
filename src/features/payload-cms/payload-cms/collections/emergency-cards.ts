import {
  canEditEmergencyInfo,
  EMERGENCY_INFO_ROLES,
  hiddenUnlessRole,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { minimalEditorFeatures } from '@/features/payload-cms/payload-cms/plugins/lexical-editor';
import { LastEditedByUserField } from '@/features/payload-cms/payload-cms/shared-fields/last-edited-by-user-field';
import { asLocalizedCollection } from '@/features/payload-cms/payload-cms/utils/localized-collection';
import { AlignFeature, lexicalEditor, UnorderedListFeature } from '@payloadcms/richtext-lexical';
import type { CollectionConfig } from 'payload';

export const EmergencyCardsCollection: CollectionConfig = asLocalizedCollection({
  slug: 'emergency-cards',
  admin: {
    useAsTitle: 'title',
    group: AdminPanelDashboardGroups.AppContent.label,
    hidden: hiddenUnlessRole(EMERGENCY_INFO_ROLES),
    defaultColumns: ['title', 'publishingStatus', 'updatedAt'],
  },
  labels: {
    singular: {
      en: 'Emergency Card',
      de: 'Notfallkarte',
      fr: 'Carte d’urgence',
    },
    plural: {
      en: 'Emergency Cards',
      de: 'Notfallkarten',
      fr: 'Cartes d’urgence',
    },
  },
  access: {
    // Anyone may read the emergency procedures, but only once they are published in the locale
    // read. A card that was never published is still a document, and the REST API would list it.
    read: ({ req }) =>
      canEditEmergencyInfo({ req }) || { _localized_status: { equals: { published: true } } },
    create: canEditEmergencyInfo,
    update: canEditEmergencyInfo,
    delete: canEditEmergencyInfo,
    readVersions: canEditEmergencyInfo,
  },
  fields: [
    {
      name: 'title',
      label: {
        en: 'Title',
        de: 'Titel',
        fr: 'Titre',
      },
      type: 'text',
      required: true,
      localized: true,
    },
    {
      name: 'description',
      label: {
        en: 'Description',
        de: 'Beschreibung',
        fr: 'Description',
      },
      type: 'text',
      required: true,
      localized: true,
    },
    {
      name: 'procedure',
      label: {
        en: 'Procedure (Rich Text)',
        de: 'Vorgehen (Rich Text)',
        fr: 'Procédure (Texte riche)',
      },
      type: 'richText',
      required: true,
      localized: true,
      editor: lexicalEditor({
        features: [...minimalEditorFeatures, UnorderedListFeature(), AlignFeature()],
      }),
    },
    {
      name: 'documents',
      label: {
        en: 'Linked Documents (PDFs)',
        de: 'Verknüpfte Dokumente (PDFs)',
        fr: 'Documents liés (PDFs)',
      },
      type: 'relationship',
      relationTo: 'documents',
      hasMany: true,
      localized: false,
    },
    {
      name: 'images',
      label: {
        en: 'Linked Images',
        de: 'Verknüpfte Bilder',
        fr: 'Images liées',
      },
      type: 'relationship',
      relationTo: 'images',
      hasMany: true,
      localized: false,
    },
    {
      name: 'isExpandedByDefault',
      label: {
        en: 'Expanded by default',
        de: 'Standardmässig ausgeklappt',
        fr: 'Développé par défaut',
      },
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: {
          en: 'If enabled, this card will be expanded by default when viewing the emergency page.',
          de: 'Wenn aktiviert, wird diese Karte auf der Notfallseite standardmässig ausgeklappt angezeigt.',
          fr: 'Si activé, cette carte sera développée par défaut sur la page d’urgence.',
        },
      },
    },
    {
      name: 'isNonMinifiable',
      label: {
        en: 'Non-minifiable (cannot be collapsed)',
        de: 'Nicht einklappbar',
        fr: 'Non repliable',
      },
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: {
          en: 'If enabled, this card will always remain expanded and cannot be collapsed by users.',
          de: 'Wenn aktiviert, bleibt diese Karte immer ausgeklappt und kann von Benutzern nicht eingeklappt werden.',
          fr: 'Si activé, cette carte restera toujours développée et ne pourra pas être repliée par les utilisateurs.',
        },
      },
    },
    LastEditedByUserField,
  ],
});
