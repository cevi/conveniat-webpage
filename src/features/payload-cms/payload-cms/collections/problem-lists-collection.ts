import {
  canReadCampReferences,
  hasAdminOrWebAccess,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import {
  flushPageCacheOnChange,
  flushPageCacheOnDelete,
} from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { FORUM_TITLE_MAX_LENGTH } from '@/lib/forum-shared';
import { PROBLEM_ICON_LABELS } from '@/lib/problem-icon-names';
import type { CollectionConfig } from 'payload';

/** More tiles than this do not fit beside the map on a small phone. */
const MAX_PROBLEMS = 9;

/**
 * The usual problems of one kind of place, like all the places with drinking water. A place on
 * the map picks a list, and the app offers its problems to tap where somebody reports one there.
 */
export const ProblemListsCollection: CollectionConfig = {
  slug: 'problem-lists',
  hooks: {
    afterChange: [flushPageCacheOnChange],
    afterDelete: [flushPageCacheOnDelete],
  },
  admin: {
    useAsTitle: 'title',
    group: AdminPanelDashboardGroups.AppCampsite.label,
    defaultColumns: ['title', 'updatedAt'],
    description: {
      en: 'The usual problems of one kind of place, like all the places with drinking water. In the app, people tap one of them instead of writing. Choose the list on the place, under «Markierungen auf Lagerplatzkarte».',
      de: 'Die üblichen Probleme einer Art von Ort, zum Beispiel aller Trinkwasserstellen. In der App tippt man eines davon an, statt zu schreiben. Welche Liste gilt, wählst du beim Ort unter «Markierungen auf Lagerplatzkarte».',
      fr: 'Les problèmes habituels d’un type de lieu, par exemple tous les points d’eau potable. Dans l’app, on en touche un au lieu d’écrire. La liste se choisit sur le lieu, sous «Annotations de la carte du camp».',
    },
  },
  labels: {
    singular: { en: 'Problem List', de: 'Problemliste', fr: 'Liste de problèmes' },
    plural: { en: 'Problem Lists', de: 'Problemlisten', fr: 'Listes de problèmes' },
  },
  access: {
    // reference data, as the places on the map that point at it
    read: canReadCampReferences,
    create: hasAdminOrWebAccess,
    update: hasAdminOrWebAccess,
    delete: hasAdminOrWebAccess,
  },
  fields: [
    {
      name: 'title',
      label: { en: 'Kind of place', de: 'Art des Orts', fr: 'Type de lieu' },
      type: 'text',
      required: true,
      admin: {
        description: {
          en: 'Only editors see this name, e.g. «Trinkwasser» or «WC».',
          de: 'Diesen Namen sehen nur Editoren, zum Beispiel «Trinkwasser» oder «WC».',
          fr: 'Seuls les éditeurs voient ce nom, par exemple «Trinkwasser» ou «WC».',
        },
      },
    },
    {
      name: 'problems',
      label: { en: 'Problems', de: 'Probleme', fr: 'Problèmes' },
      labels: {
        singular: { en: 'Problem', de: 'Problem', fr: 'Problème' },
        plural: { en: 'Problems', de: 'Probleme', fr: 'Problèmes' },
      },
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: MAX_PROBLEMS,
      admin: {
        description: {
          en: 'In this order in the app, the most frequent first. «Something else» is always there as well.',
          de: 'In dieser Reihenfolge in der App, das häufigste zuerst. «Etwas anderes» steht immer auch da.',
          fr: 'Dans cet ordre dans l’app, le plus fréquent en premier. «Autre chose» y figure toujours aussi.',
        },
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'label',
              label: { en: 'Problem', de: 'Problem', fr: 'Problème' },
              type: 'text',
              required: true,
              localized: true,
              // it becomes the title of the forum post
              maxLength: FORUM_TITLE_MAX_LENGTH,
              admin: {
                description: {
                  en: 'Two or three words, e.g. «Hahn defekt». It becomes the title of the report.',
                  de: 'Zwei bis drei Wörter, zum Beispiel «Hahn defekt». Das wird der Titel der Meldung.',
                  fr: 'Deux ou trois mots, par exemple «Robinet défectueux». Ce sera le titre du signalement.',
                },
              },
            },
            {
              name: 'icon',
              label: { en: 'Symbol', de: 'Symbol', fr: 'Symbole' },
              type: 'select',
              required: true,
              defaultValue: 'TriangleAlert',
              options: Object.entries(PROBLEM_ICON_LABELS).map(([value, label]) => ({
                value,
                label,
              })),
              admin: {
                components: {
                  Field: '@/features/payload-cms/payload-cms/components/fields/icon-select-field',
                },
              },
            },
          ],
        },
      ],
    },
  ],
};
