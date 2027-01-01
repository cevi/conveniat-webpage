import {
  canReadCampReferences,
  hasAdminOrWebAccess,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { minimalEditorFeatures } from '@/features/payload-cms/payload-cms/plugins/lexical-editor';
import { LastEditedByUserField } from '@/features/payload-cms/payload-cms/shared-fields/last-edited-by-user-field';
import { MapCoordinates } from '@/features/payload-cms/payload-cms/shared-fields/map-coordinates/map-coordinates';
import { MapPolygon } from '@/features/payload-cms/payload-cms/shared-fields/map-polygon/map-polygon';
import {
  flushPageCacheOnChange,
  flushPageCacheOnDelete,
} from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { patchRichTextLinkHook } from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';
import {
  defaultEditorLexicalConfig,
  HeadingFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical';
import type { CollectionConfig, Field, TextFieldSingleValidation } from 'payload';

export const mapAnnotationDescriptionLexicalEditorSettings = lexicalEditor({
  features: [
    ...minimalEditorFeatures,
    HeadingFeature({
      enabledHeadingSizes: ['h3'],
    }),
  ],
  lexical: defaultEditorLexicalConfig,
});

const AnnotationPointField: Field = MapCoordinates;
AnnotationPointField.admin = {
  ...MapCoordinates.admin,
  condition: (_, siblingData: Partial<CampMapAnnotation>): boolean =>
    siblingData['annotationType'] === 'marker',
};

export const CampMapAnnotationsCollection: CollectionConfig = {
  slug: 'camp-map-annotations',
  trash: true,
  // no drafts: a save is on the map at once, and an older state can be restored
  versions: { maxPerDoc: 100 },
  hooks: { afterChange: [flushPageCacheOnChange], afterDelete: [flushPageCacheOnDelete] },

  labels: {
    singular: {
      en: 'Camp Map Annotation',
      de: 'Markierung auf Lagerplatzkarte',
      fr: 'Annotation de la carte du camp',
    },
    plural: {
      en: 'Camp Map Annotations',
      de: 'Markierungen auf Lagerplatzkarte',
      fr: 'Annotations de la carte du camp',
    },
  },
  admin: {
    useAsTitle: 'title',
    group: AdminPanelDashboardGroups.AppCampsite.label,
    groupBy: true,
    /** this is broken with our localized versions */
    disableCopyToLocale: true,
    components: {
      edit: {
        beforeDocumentControls: [
          {
            path: '@/features/payload-cms/payload-cms/components/live-preview-restorer',
          },
        ],
      },
    },
  },
  access: {
    // reference data the story and the Schichteinsätze point at, as the Quartiere; the app
    // reads it server-side for everybody
    read: canReadCampReferences,
    create: hasAdminOrWebAccess,
    update: hasAdminOrWebAccess,
    delete: hasAdminOrWebAccess,
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Map Configuration',
          fields: [
            {
              name: 'title',
              label: 'Title',
              type: 'text',
              required: true,
              localized: true,
              admin: {
                description: {
                  en: 'The title of the annotation.',
                  de: 'Der Titel der Markierung.',
                  fr: "Le titre de l'annotation.",
                },
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'color',
                  label: {
                    en: 'Color',
                    de: 'Farbe',
                    fr: 'Couleur',
                  },
                  type: 'select',
                  hooks: {
                    beforeValidate: [
                      ({ value }: { value?: unknown }): unknown => {
                        if (typeof value === 'string' && value.startsWith('#')) {
                          return value.slice(1);
                        }
                        return value;
                      },
                    ],
                    afterRead: [
                      ({ value }: { value?: unknown }): unknown => {
                        if (typeof value === 'string' && value.startsWith('#')) {
                          return value.slice(1);
                        }
                        return value;
                      },
                    ],
                  },
                  options: [
                    {
                      label: {
                        en: 'Gray',
                        de: 'Grau',
                        fr: 'Gris',
                      },
                      value: '78909c',
                    },
                    {
                      label: {
                        en: 'Yellow',
                        de: 'Yellow',
                        fr: 'Yellow',
                      },
                      value: 'fbc02d',
                    },
                    {
                      label: {
                        en: 'Orange',
                        de: 'Orange',
                        fr: 'Orange',
                      },
                      value: 'ff8126',
                    },
                    {
                      label: {
                        en: 'Violet',
                        de: 'Violett',
                        fr: 'Violet',
                      },
                      value: 'b56aff',
                    },
                    {
                      label: {
                        en: 'Rose',
                        de: 'Rosa',
                        fr: 'Rose',
                      },
                      value: 'f848c7',
                    },
                    {
                      label: {
                        en: 'Green',
                        de: 'Grün',
                        fr: 'Vert',
                      },
                      value: '16a672',
                    },
                    {
                      label: {
                        en: 'Blue',
                        de: 'Blau',
                        fr: 'Bleu',
                      },
                      value: '1e88e5',
                    },
                    {
                      label: {
                        en: 'Red',
                        de: 'Rot',
                        fr: 'Rouge',
                      },
                      value: 'f64955',
                    },
                  ],
                },
                {
                  name: 'annotationType',
                  label: 'Annotation Type',
                  type: 'select',
                  required: true,
                  options: [
                    {
                      label: 'Marker',
                      value: 'marker',
                    },
                    {
                      label: 'Closed Polygon',
                      value: 'polygon',
                    },
                  ],
                  defaultValue: 'marker',
                },
                {
                  name: 'icon',
                  label: 'Icon',
                  type: 'select',
                  required: true,
                  localized: true,
                  /*
                   * No map-pin option on purpose: the app draws that symbol on the annotation a
                   * helper has selected, the way any map marks the place you looked up. An
                   * annotation carrying it as its own icon would claim to be selected wherever
                   * it appeared. Annotations saved with it before this still render - as the
                   * fallback icon, not as a pin.
                   */
                  options: [
                    {
                      label: {
                        en: 'Tent',
                        de: 'Zelt',
                        fr: 'Tente',
                      },
                      value: 'Tent',
                    },
                    {
                      label: {
                        en: 'Restaurant',
                        de: 'Restaurant',
                        fr: 'Restauration',
                      },
                      value: 'Utensils',
                    },
                    {
                      label: {
                        en: 'Flag',
                        de: 'Flagge',
                        fr: 'Drapeau',
                      },
                      value: 'Flag',
                    },
                    {
                      label: {
                        en: 'Help',
                        de: 'Hilfe',
                        fr: 'Aide',
                      },
                      value: 'HelpCircle',
                    },
                    {
                      label: {
                        en: 'Recycle Station',
                        de: 'Recycling Station',
                        fr: 'Station de recyclage',
                      },
                      value: 'Recycle',
                    },
                    {
                      label: {
                        en: 'Faucet',
                        de: 'Wasserhahn',
                        fr: 'Robinet',
                      },
                      value: 'GlassWater',
                    },
                    {
                      label: {
                        en: 'Stage',
                        de: 'Bühne',
                        fr: 'Scène',
                      },
                      value: 'Stage',
                    },
                    {
                      label: {
                        en: 'Toilet',
                        de: 'Toilette',
                        fr: 'Toilette',
                      },
                      value: 'Toilet',
                    },
                    {
                      label: {
                        en: 'Medical Assistance',
                        de: 'Medizinische Hilfe',
                        fr: 'Assistance médicale',
                      },
                      value: 'BriefcaseMedical',
                    },
                  ],
                  admin: {
                    condition: (_, siblingData: Partial<CampMapAnnotation>) =>
                      siblingData.annotationType === 'marker',
                    components: {
                      Field:
                        '@/features/payload-cms/payload-cms/components/fields/icon-select-field',
                    },
                  },
                },
                {
                  name: 'importance',
                  label: {
                    en: 'Importance',
                    de: 'Wichtigkeit',
                    fr: 'Importance',
                  },
                  type: 'select',
                  required: true,
                  defaultValue: 'high',
                  options: [
                    { label: 'High', value: 'high' },
                    { label: 'Medium', value: 'medium' },
                    { label: 'Low', value: 'low' },
                  ],
                  admin: {
                    description: {
                      en: 'Controls at which zoom levels the annotation is visible (High = always, Medium = slightly zoomed in, Low = fully zoomed in).',
                      de: 'Steuert, auf welchen Zoomstufen die Markierung sichtbar ist (Hoch = immer, Mittel = leicht herangezoomt, Niedrig = voll herangezoomt).',
                      fr: "Contrôle à quels niveaux de zoom l'annotation est visible (Haut = toujours, Moyen = légèrement zoomé, Bas = complètement zoomé).",
                    },
                  },
                },
              ],
            },
            AnnotationPointField,
            MapPolygon,
            {
              name: 'showLabel',
              label: {
                en: 'Show Title on Map',
                de: 'Titel auf der Karte anzeigen',
                fr: 'Afficher le titre sur la carte',
              },
              type: 'checkbox',
              defaultValue: true,
              admin: {
                condition: (_, siblingData: Partial<CampMapAnnotation>): boolean =>
                  siblingData.annotationType === 'marker',
                description: {
                  en: 'If checked, the title is shown next to the marker as soon as the map is zoomed in far enough.',
                  de: 'Wenn aktiviert, wird der Titel neben der Markierung angezeigt, sobald die Karte weit genug herangezoomt ist.',
                  fr: 'Si coché, le titre est affiché à côté du marqueur dès que la carte est suffisamment zoomée.',
                },
              },
            },
            {
              name: 'isInteractive',
              label: {
                en: 'Interactive',
                de: 'Interaktiv',
                fr: 'Interactif',
              },
              type: 'checkbox',
              defaultValue: true,
              admin: {
                condition: (data) => data['annotationType'] === 'polygon',
                description: {
                  en: 'If checked, the polygon will be clickable and show metadata. If unchecked, it will be a background-only shape.',
                  de: 'Wenn aktiviert, ist das Polygon anklickbar und zeigt Metadaten an. Wenn deaktiviert, ist es nur eine Hintergrundform.',
                  fr: "Si coché, le polygone sera cliquable et affichera les métadonnées. Si décoché, ce sera une forme d'arrière-plan uniquement.",
                },
              },
            },
            {
              name: 'hiddenOnDefaultMap',
              label: {
                en: 'Hidden on Default Map',
                de: 'Auf Hauptkarte verstecken',
                fr: 'Caché sur la carte par défaut',
              },
              type: 'checkbox',
              defaultValue: false,
              admin: {
                description: {
                  en: 'If checked, this annotation will not be shown on the main map, but programme blocks and shifts can still link to it.',
                  de: 'Wenn aktiviert, wird diese Markierung nicht auf der Hauptkarte angezeigt, kann aber trotzdem aus Programmblöcken und Schichteinsätzen verlinkt werden.',
                  fr: 'Si coché, cette annotation ne sera pas affichée sur la carte principale, mais les blocs du programme et les services peuvent toujours y renvoyer.',
                },
              },
            },
          ],
        },
        {
          label: 'Metadata',
          admin: {
            condition: (_, siblingData: Partial<CampMapAnnotation>) =>
              siblingData.annotationType === 'marker' ||
              (siblingData as { isInteractive?: boolean }).isInteractive !== false,
          },
          fields: [
            {
              name: 'enableSupportChat',
              label: {
                en: 'Allow reporting problems',
                de: 'Problem melden ermöglichen',
                fr: 'Permettre de signaler un problème',
              },
              type: 'checkbox',
              defaultValue: true,
              admin: {
                description: {
                  en: 'If checked, users can report a problem from this location in the forum of the app.',
                  de: 'Wenn aktiviert, können Benutzer von diesem Ort aus ein Problem im Forum der App melden.',
                  fr: 'Si coché, les utilisateurs peuvent signaler un problème depuis cet emplacement dans le forum de l’app.',
                },
              },
            },
            {
              name: 'problemList',
              label: {
                en: 'Problems to choose from',
                de: 'Probleme zur Auswahl',
                fr: 'Problèmes à choix',
              },
              type: 'relationship',
              relationTo: 'problem-lists',
              admin: {
                condition: (_, siblingData: Partial<CampMapAnnotation>) =>
                  siblingData.enableSupportChat !== false,
                description: {
                  en: 'The usual problems of this kind of place, to tap instead of writing. Without a list, people describe the problem themselves.',
                  de: 'Die üblichen Probleme dieser Art von Ort, zum Antippen statt Schreiben. Ohne Liste beschreibt man das Problem selbst.',
                  fr: 'Les problèmes habituels de ce type de lieu, à toucher au lieu d’écrire. Sans liste, on décrit le problème soi-même.',
                },
              },
            },
            {
              name: 'description',
              label: 'Description',
              type: 'richText',
              required: true,
              localized: true,
              admin: {
                description: {
                  en: 'A detailed description of the annotation.',
                  de: 'Eine detaillierte Beschreibung der Markierung.',
                  fr: "Une description détaillée de l'annotation.",
                },
              },
              editor: mapAnnotationDescriptionLexicalEditorSettings,
              hooks: patchRichTextLinkHook,
            },
            {
              name: 'openingHours',
              label: 'Opening Hours',
              type: 'array',
              fields: [
                {
                  name: 'day',
                  label: 'Day',
                  type: 'select',
                  options: [
                    { label: 'Monday', value: 'monday' },
                    { label: 'Tuesday', value: 'tuesday' },
                    { label: 'Wednesday', value: 'wednesday' },
                    { label: 'Thursday', value: 'thursday' },
                    { label: 'Friday', value: 'friday' },
                    { label: 'Saturday', value: 'saturday' },
                    { label: 'Sunday', value: 'sunday' },
                  ],
                  required: false,
                },
                {
                  name: 'time',
                  label: 'Time',
                  type: 'text',
                  required: true,
                  admin: {
                    description: {
                      en: 'Opening hours in HH:mm format (e.g., 08:00 - 18:00)',
                      de: 'Öffnungszeiten im Format HH:mm (z.B. 08:00 - 18:00)',
                      fr: "Heures d'ouverture au format HH:mm (par exemple, 08h00 - 18h00)",
                    },
                  },
                  validate: ((
                    value: string | string[] | undefined | null,
                    options: Parameters<TextFieldSingleValidation>[1],
                  ): true | string => {
                    const localeString = options.req.i18n.language;
                    const errorMessage = getValidationMessage(localeString, {
                      en: 'Invalid time format. Use HH:mm - HH:mm.',
                      de: 'Ungültiges Zeitformat. Bitte HH:mm - HH:mm verwenden.',
                      fr: 'Format de temps invalide. Utilisez HH:mm - HH:mm.',
                    });
                    if (typeof value !== 'string') {
                      return errorMessage;
                    }
                    const timePattern = /^([01]\d|2[0-3]):([0-5]\d) - ([01]\d|2[0-3]):([0-5]\d)$/;
                    return timePattern.test(value) || errorMessage;
                  }) as TextFieldSingleValidation,
                },
              ],
            },
            {
              name: 'images',
              label: 'Images',
              admin: {
                isSortable: true,
                appearance: 'drawer',
              },
              type: 'relationship',
              relationTo: 'images',
              hasMany: true,
              required: false,
            },
          ],
        },
        {
          label: 'System',
          fields: [LastEditedByUserField],
        },
      ],
    },
  ],
};
