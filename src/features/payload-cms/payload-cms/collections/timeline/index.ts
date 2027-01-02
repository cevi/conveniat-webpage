import {
  hasAdminOrWebAccess,
  hasEditorialAccess,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { instagramEmbedBlock } from '@/features/payload-cms/payload-cms/shared-blocks/instagram-embed-block';
import { newsCardBlock } from '@/features/payload-cms/payload-cms/shared-blocks/news-card-block';
import { richTextArticleBlock } from '@/features/payload-cms/payload-cms/shared-blocks/rich-text-article-block';
import { singlePictureBlock } from '@/features/payload-cms/payload-cms/shared-blocks/single-picture-block';
import { internalAuthorsField } from '@/features/payload-cms/payload-cms/shared-fields/internal-authors-field';
import { internalPageNameField } from '@/features/payload-cms/payload-cms/shared-fields/internal-page-name-field';
import { internalStatusField } from '@/features/payload-cms/payload-cms/shared-fields/internal-status-field';
import { LastEditedByUserField } from '@/features/payload-cms/payload-cms/shared-fields/last-edited-by-user-field';
import {
  flushPageCacheOnChange,
  flushPageCacheOnDelete,
} from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { asLocalizedCollection } from '@/features/payload-cms/payload-cms/utils/localized-collection';
import type { CollectionConfig } from 'payload';

export const TimelineCollection: CollectionConfig = asLocalizedCollection({
  slug: 'timeline',
  trash: true,
  access: {
    read: hasEditorialAccess,
    create: hasAdminOrWebAccess,
    update: hasEditorialAccess,
    delete: hasAdminOrWebAccess,
  },
  hooks: { afterChange: [flushPageCacheOnChange], afterDelete: [flushPageCacheOnDelete] },

  labels: {
    singular: {
      en: 'Timeline Entry',
      de: 'Zeitstrahl-Eintrag',
      fr: 'Entrée de la chronologie',
    },
    plural: {
      en: 'Timeline Entries',
      de: 'Zeitstrahl-Einträge',
      fr: 'Entrées de la chronologie',
    },
  },

  admin: {
    group: AdminPanelDashboardGroups.WebpageContent.label,
    groupBy: true,
    /** this is broken with our localized versions */
    disableCopyToLocale: true,
    description: {
      en: 'A dated entry that the timeline of its categories shows on the website.',
      de: 'Ein Eintrag mit Datum, den der Zeitstrahl seiner Kategorien auf der Website zeigt.',
      fr: 'Une entrée datée que la chronologie de ses catégories affiche sur le site Web.',
    },
    defaultColumns: [
      'internalPageName',
      'internalStatus',
      'authors',
      'publishingStatus',
      'updatedAt',
    ],
  },

  fields: [
    internalPageNameField,
    internalAuthorsField,
    internalStatusField,

    // this should be moved inside an unnamed group, but then
    // storing the date field does not work.
    // Hotfix: move the next few fields into the root scope.
    {
      name: 'date',
      type: 'date',
      label: {
        en: 'Shown Date',
        de: 'Angezeigte Datum',
        fr: 'Date affichée',
      },
      admin: {
        date: {
          pickerAppearance: 'dayAndTime',
          displayFormat: 'yyyy-MM-dd HH:mm',
          timeIntervals: 15,
        },
      },
      required: true,
      index: true,
    },
    {
      name: 'dateFormat',
      type: 'select',
      label: {
        en: 'Date Format',
        de: 'Datumsformat',
        fr: 'Format de la date',
      },
      defaultValue: 'fullDateAndTime',
      options: [
        {
          label: {
            en: 'Full Date including Time',
            de: 'Vollständiges Datum inkl. Zeit',
            fr: "Date complète y compris l'heure",
          },
          value: 'fullDateAndTime',
        },
        {
          label: {
            en: 'Full Date (Without Time)',
            de: 'Vollständiges Datum (ohne Zeit)',
            fr: 'Date complète (sans heure)',
          },
          value: 'fullDate',
        },
        {
          label: {
            en: 'Year and Month',
            de: 'Jahr und Monat',
            fr: 'Année et mois',
          },
          value: 'yearAndMonth',
        },
      ],
    },
    {
      name: 'title',
      label: {
        en: 'Title',
        de: 'Titel',
        fr: 'Titre',
      },
      type: 'text',
      localized: true,
      required: true,
      admin: {
        description: {
          en: 'This is the title that will be displayed on the page.',
          de: 'Dies ist der Titel, der auf der Seite angezeigt wird.',
          fr: "C'est le titre qui sera affiché sur la page.",
        },
      },
    },
    {
      name: 'mainContent',
      type: 'blocks',
      required: false,
      localized: true,
      admin: {
        description: {
          en: 'The main content of the page',
          de: 'Der Hauptinhalt der Seite',
          fr: 'Le contenu principal de la page',
        },
      },
      blocks: [richTextArticleBlock, singlePictureBlock, instagramEmbedBlock, newsCardBlock],
    },
    {
      name: 'categories',
      relationTo: 'timelineCategory',
      label: {
        de: 'Zeitstrahl-Kategorien',
        en: 'Timeline Categories',
        fr: 'Catégories de la chronologie',
      },
      admin: {
        appearance: 'select',
      },
      type: 'relationship',
      hasMany: true,
    },
    LastEditedByUserField,
  ],
});
