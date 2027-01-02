import {
  canEditEmergencyInfo,
  EMERGENCY_INFO_ROLES,
  hiddenUnlessRole,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { EMERGENCY_CARD_SECTIONS } from '@/features/payload-cms/payload-cms/collections/emergency-card-sections';
import { minimalEditorFeatures } from '@/features/payload-cms/payload-cms/plugins/lexical-editor';
import { LastEditedByUserField } from '@/features/payload-cms/payload-cms/shared-fields/last-edited-by-user-field';
import { asLocalizedCollection } from '@/features/payload-cms/payload-cms/utils/localized-collection';
import { PUBLISHED_IN_LOCALE } from '@/features/payload-cms/payload-cms/utils/published-in-locale';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import { AlignFeature, lexicalEditor, UnorderedListFeature } from '@payloadcms/richtext-lexical';
import type { CollectionConfig, TextFieldSingleValidation } from 'payload';

/** With several numbers the label is what tells them apart; a single one is named by the card. */
const validateNumberLabel: TextFieldSingleValidation = (value, { data, req }) => {
  const { phoneNumbers } = data as { phoneNumbers?: unknown[] | null };
  if ((phoneNumbers?.length ?? 0) < 2 || (value ?? '').trim() !== '') return true;
  return getValidationMessage(req.i18n.language, {
    de: 'Bei mehreren Nummern braucht jede eine Bezeichnung.',
    en: 'With several numbers, each one needs a name.',
    fr: 'S’il y a plusieurs numéros, chacun a besoin d’un nom.',
  });
};

export const EmergencyCardsCollection: CollectionConfig = asLocalizedCollection({
  slug: 'emergency-cards',
  admin: {
    useAsTitle: 'title',
    group: AdminPanelDashboardGroups.AppContent.label,
    hidden: hiddenUnlessRole(EMERGENCY_INFO_ROLES),
    defaultColumns: ['title', 'section', 'order', 'publishingStatus', 'updatedAt'],
    description: {
      en: 'The rows of the page "Emergency" in the app. The operations centre always comes first; its number is in the alert settings.',
      de: 'Die Zeilen der Seite «Notfall» in der App. Zuoberst steht immer die Einsatzzentrale, ihre Nummer steht in den Alert Einstellungen.',
      fr: 'Les lignes de la page « Urgence » dans l’app. La centrale d’intervention est toujours en premier, son numéro se trouve dans les paramètres Alert.',
    },
  },
  // the order of the page: section by section, and the order field within each
  defaultSort: ['section', 'order'],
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
    read: ({ req }) => canEditEmergencyInfo({ req }) || PUBLISHED_IN_LOCALE,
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
        en: 'Short description',
        de: 'Kurzbeschreibung',
        fr: 'Description courte',
      },
      type: 'text',
      required: true,
      localized: true,
      admin: {
        description: {
          en: 'A few words under the title, e.g. "Packing and meeting points". If the card has exactly one phone number, the number is shown there and this text moves into the opened card.',
          de: 'Wenige Worte unter dem Titel, z.B. «Packen und Treffpunkte». Hat die Karte genau eine Telefonnummer, steht dort die Nummer und dieser Text in der geöffneten Karte.',
          fr: 'Quelques mots sous le titre, p. ex. « Bagages et points de rassemblement ». Si la carte a exactement un numéro de téléphone, c’est le numéro qui s’affiche et ce texte passe dans la carte ouverte.',
        },
      },
    },
    {
      name: 'phoneNumbers',
      label: {
        en: 'Phone numbers',
        de: 'Telefonnummern',
        fr: 'Numéros de téléphone',
      },
      labels: {
        singular: { en: 'Phone number', de: 'Telefonnummer', fr: 'Numéro de téléphone' },
        plural: { en: 'Phone numbers', de: 'Telefonnummern', fr: 'Numéros de téléphone' },
      },
      type: 'array',
      admin: {
        description: {
          en: 'One number: people call it straight from the list. Several numbers: the opened card shows them below each other. Leave empty if there is nothing to call.',
          de: 'Eine Nummer: Man ruft sie direkt aus der Liste an. Mehrere Nummern: Die geöffnete Karte zeigt sie untereinander. Leer lassen, wenn es nichts anzurufen gibt.',
          fr: 'Un numéro : on l’appelle directement depuis la liste. Plusieurs numéros : la carte ouverte les affiche l’un sous l’autre. Laisser vide s’il n’y a rien à appeler.',
        },
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'label',
              label: { en: 'Name', de: 'Bezeichnung', fr: 'Nom' },
              type: 'text',
              localized: true,
              validate: validateNumberLabel,
              admin: {
                description: {
                  en: 'Who answers, e.g. "Fire brigade". Not needed for a single number.',
                  de: 'Wer abnimmt, z.B. «Feuerwehr». Bei einer einzigen Nummer nicht nötig.',
                  fr: 'Qui répond, p. ex. « Pompiers ». Inutile pour un seul numéro.',
                },
              },
            },
            {
              name: 'number',
              label: { en: 'Number', de: 'Nummer', fr: 'Numéro' },
              type: 'text',
              required: true,
              admin: {
                description: {
                  en: 'As it should be read, e.g. 044 123 45 67 or 118. The same in every language.',
                  de: 'So, wie man sie lesen soll, z.B. 044 123 45 67 oder 118. In allen Sprachen gleich.',
                  fr: 'Comme on doit le lire, p. ex. 044 123 45 67 ou 118. Identique dans toutes les langues.',
                },
              },
            },
          ],
        },
      ],
    },
    {
      name: 'procedure',
      label: {
        en: 'Text',
        de: 'Text',
        fr: 'Texte',
      },
      type: 'richText',
      required: true,
      localized: true,
      editor: lexicalEditor({
        features: [...minimalEditorFeatures, UnorderedListFeature(), AlignFeature()],
      }),
      admin: {
        description: {
          en: 'What people read when they tap the row. The most important thing first, in short sentences.',
          de: 'Das liest man nach dem Antippen der Zeile. Das Wichtigste zuerst, in kurzen Sätzen.',
          fr: 'Ce qu’on lit après avoir touché la ligne. Le plus important d’abord, en phrases courtes.',
        },
      },
    },
    {
      name: 'documents',
      label: {
        en: 'PDFs',
        de: 'PDFs',
        fr: 'PDF',
      },
      type: 'relationship',
      relationTo: 'documents',
      hasMany: true,
      localized: true,
      filterOptions: { mimeType: { equals: 'application/pdf' } },
      hooks: {
        // Payload falls back to German for a missing value only, and an emptied list is not one
        beforeChange: [
          ({ value }: { value?: unknown }): unknown =>
            Array.isArray(value) && value.length === 0 ? null : value,
        ],
      },
      admin: {
        description: {
          en: 'Opens from the card with a button. Choose the PDF for each language separately; where a language has none, the app opens the German one.',
          de: 'Öffnet sich in der Karte über einen Knopf. Wähle das PDF für jede Sprache einzeln; hat eine Sprache keines, öffnet die App das deutsche.',
          fr: 'S’ouvre depuis la carte avec un bouton. Choisis le PDF séparément pour chaque langue ; si une langue n’en a pas, l’app ouvre le PDF allemand.',
        },
      },
    },
    {
      name: 'images',
      label: {
        en: 'Images',
        de: 'Bilder',
        fr: 'Images',
      },
      type: 'relationship',
      relationTo: 'images',
      hasMany: true,
      localized: false,
      admin: {
        description: {
          en: 'Shown below the text, the same in every language.',
          de: 'Stehen unter dem Text, in allen Sprachen dieselben.',
          fr: 'Affichées sous le texte, les mêmes dans toutes les langues.',
        },
      },
    },
    {
      name: 'section',
      label: { en: 'Section', de: 'Rubrik', fr: 'Rubrique' },
      type: 'select',
      required: true,
      defaultValue: 'info',
      options: EMERGENCY_CARD_SECTIONS.map(({ value, label }) => ({ value, label })),
      admin: {
        position: 'sidebar',
        description: {
          en: 'The heading under which the row stands on the emergency page.',
          de: 'Die Überschrift, unter der die Zeile auf der Notfallseite steht.',
          fr: 'Le titre sous lequel la ligne se trouve sur la page d’urgence.',
        },
      },
    },
    {
      name: 'order',
      label: { en: 'Order', de: 'Reihenfolge', fr: 'Ordre' },
      type: 'number',
      required: true,
      defaultValue: 100,
      admin: {
        position: 'sidebar',
        description: {
          en: 'Within the section, the smaller number comes first. Steps of ten, like 10, 20, 30, leave room for a new card in between.',
          de: 'Innerhalb der Rubrik kommt die kleinere Zahl zuerst. Zehnerschritte wie 10, 20, 30 lassen Platz für eine neue Karte dazwischen.',
          fr: 'Dans la rubrique, le plus petit nombre vient en premier. Des pas de dix, comme 10, 20, 30, laissent de la place pour une nouvelle carte.',
        },
      },
    },
    {
      name: 'icon',
      label: { en: 'Icon', de: 'Symbol', fr: 'Symbole' },
      type: 'select',
      required: true,
      defaultValue: 'Info',
      options: [
        { value: 'Info', label: { en: 'Info', de: 'Info', fr: 'Info' } },
        { value: 'Phone', label: { en: 'Phone', de: 'Telefon', fr: 'Téléphone' } },
        {
          value: 'HeartHandshake',
          label: {
            en: 'Heart with hands (violet)',
            de: 'Herz mit Händen (violett)',
            fr: 'Cœur et mains (violet)',
          },
        },
        {
          value: 'BriefcaseMedical',
          label: { en: 'First-aid kit', de: 'Sanitätskoffer', fr: 'Trousse de secours' },
        },
        { value: 'Luggage', label: { en: 'Suitcase', de: 'Reisekoffer', fr: 'Valise' } },
        {
          value: 'TriangleAlert',
          label: { en: 'Warning sign', de: 'Warndreieck', fr: 'Panneau d’avertissement' },
        },
        {
          value: 'ScrollText',
          label: { en: 'Rules', de: 'Regelblatt', fr: 'Feuille de règles' },
        },
        { value: 'Flame', label: { en: 'Flame', de: 'Flamme', fr: 'Flamme' } },
        { value: 'Ruler', label: { en: 'Ruler', de: 'Massstab', fr: 'Règle graduée' } },
        { value: 'Wine', label: { en: 'Wine glass', de: 'Weinglas', fr: 'Verre de vin' } },
        { value: 'Scale', label: { en: 'Scales', de: 'Waage', fr: 'Balance' } },
        { value: 'Car', label: { en: 'Car', de: 'Auto', fr: 'Voiture' } },
      ],
      admin: {
        position: 'sidebar',
        description: {
          en: 'Stands in front of the title. The heart with hands also turns the row violet and is meant for psychological help.',
          de: 'Steht vor dem Titel. Das Herz mit Händen färbt die Zeile violett und ist für die psychologische Hilfe gedacht.',
          fr: 'Se trouve devant le titre. Le cœur avec les mains colore la ligne en violet et est prévu pour l’aide psychologique.',
        },
      },
    },
    LastEditedByUserField,
  ],
});
