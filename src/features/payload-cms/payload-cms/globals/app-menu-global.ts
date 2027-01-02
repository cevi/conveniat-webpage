import {
  APP_MENU_ENTRY_IDS,
  APP_MENU_ENTRY_LABELS,
  APP_MENU_HEADINGS,
  DEFAULT_APP_MENU_GROUPS,
} from '@/features/payload-cms/app-menu';
import {
  isFullAdmin,
  shouldHideInAdminPanelIfNotAdmin,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { appIconOptions } from '@/features/payload-cms/payload-cms/shared-fields/app-icon-options';
import { LinkField } from '@/features/payload-cms/payload-cms/shared-fields/link-field';
import { flushPageCacheOnChangeGlobal } from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { ArrayField, Condition, GlobalConfig, TextFieldSingleValidation } from 'payload';

const isOwnLink: Condition = (_, siblingData) => siblingData['entry'] === 'link';

/** A built-in entry has a text of its own, a link has none until the editor writes one. */
const validateLabel: TextFieldSingleValidation = (label, { siblingData, req }) => {
  const isLink = (siblingData as { entry?: unknown }).entry === 'link';
  if (!isLink || (typeof label === 'string' && label.trim() !== '')) return true;
  return getValidationMessage(req.i18n.language, {
    en: 'A link needs a text',
    de: 'Ein Link braucht einen Text',
    fr: 'Un lien a besoin d’un texte',
  });
};

const entriesField: ArrayField = {
  name: 'entries',
  type: 'array',
  label: { en: 'Entries', de: 'Einträge', fr: 'Entrées' },
  labels: {
    singular: { en: 'Entry', de: 'Eintrag', fr: 'Entrée' },
    plural: { en: 'Entries', de: 'Einträge', fr: 'Entrées' },
  },
  admin: {
    initCollapsed: true,
    components: {
      RowLabel: '@/features/payload-cms/payload-cms/components/app-menu-row-label#EntryRowLabel',
    },
  },
  fields: [
    {
      name: 'entry',
      type: 'select',
      required: true,
      label: { en: 'Entry', de: 'Eintrag', fr: 'Entrée' },
      options: [
        ...APP_MENU_ENTRY_IDS.map((id) => ({ value: id, label: APP_MENU_ENTRY_LABELS[id] })),
        { value: 'link', label: { en: 'Own link', de: 'Eigener Link', fr: 'Lien personnalisé' } },
      ],
      admin: {
        description: {
          en: 'Whoever cannot use an entry does not see it: only those with the role see the Einsatzzentrale, for example.',
          de: 'Wer einen Eintrag nicht nutzen kann, sieht ihn nicht: die Einsatzzentrale etwa sieht nur, wer die Rolle dafür hat.',
          fr: 'Qui ne peut pas utiliser une entrée ne la voit pas : seules les personnes qui ont le rôle voient l’Einsatzzentrale, par exemple.',
        },
      },
    },
    {
      name: 'label',
      type: 'text',
      localized: true,
      label: { en: 'Text', de: 'Text', fr: 'Texte' },
      validate: validateLabel,
      admin: {
        description: {
          en: 'Empty: the usual text of the entry, translated. French and English fall back to German.',
          de: 'Leer: der übliche Text des Eintrags, übersetzt. Französisch und Englisch fallen auf Deutsch zurück.',
          fr: 'Vide : le texte habituel de l’entrée, traduit. Le français et l’anglais se rabattent sur l’allemand.',
        },
      },
    },
    {
      name: 'icon',
      type: 'select',
      required: true,
      defaultValue: 'Info',
      label: { en: 'Icon', de: 'Icon', fr: 'Icône' },
      options: appIconOptions,
      admin: {
        condition: isOwnLink,
        components: {
          Field: '@/features/payload-cms/payload-cms/components/fields/icon-select-field',
        },
      },
    },
    { ...LinkField(), admin: { condition: isOwnLink } },
  ],
};

/**
 * The groups and entries of the app's menu, on a phone and in the app's column on a desktop.
 *
 * Not an `asLocalizedGlobal`: the order is one for all languages, and a new order that is live in
 * one language and not in another is worse than no drafts.
 */
export const AppMenuGlobal: GlobalConfig = {
  slug: 'app-menu',
  label: { en: 'App Menu', de: 'App-Menü', fr: "Menu de l'application" },
  access: {
    read: () => true,
    update: isFullAdmin,
  },
  admin: {
    group: AdminPanelDashboardGroups.AppContent.label,
    hidden: shouldHideInAdminPanelIfNotAdmin,
    description: {
      en: 'The groups of the menu in the app and what is in them, in the same order for every language. The language and the search always stand at the top. Saved changes are live at once.',
      de: 'Die Gruppen im Menü der App und was darin steht, in allen Sprachen in derselben Reihenfolge. Sprache und Suche stehen immer zuoberst. Gespeicherte Änderungen sind sofort live.',
      fr: 'Les groupes du menu de l’application et leur contenu, dans le même ordre pour toutes les langues. La langue et la recherche sont toujours tout en haut. Les modifications enregistrées sont visibles immédiatement.',
    },
  },
  hooks: { afterChange: [flushPageCacheOnChangeGlobal] },
  fields: [
    {
      name: 'missingEntries',
      type: 'ui',
      admin: {
        components: {
          Field:
            '@/features/payload-cms/payload-cms/components/app-menu-missing-entries#AppMenuMissingEntries',
        },
      },
    },
    {
      name: 'groups',
      type: 'array',
      label: { en: 'Groups', de: 'Gruppen', fr: 'Groupes' },
      labels: {
        singular: { en: 'Group', de: 'Gruppe', fr: 'Groupe' },
        plural: { en: 'Groups', de: 'Gruppen', fr: 'Groupes' },
      },
      defaultValue: DEFAULT_APP_MENU_GROUPS,
      admin: {
        description: {
          en: 'Drag groups and entries to sort them. A group without an entry the reader may see is left out. Without any group, the app shows its default menu.',
          de: 'Ziehe Gruppen und Einträge, um sie zu sortieren. Eine Gruppe, aus der jemand keinen Eintrag sehen darf, fällt für diese Person weg. Ohne Gruppen zeigt die App ihr Standardmenü.',
          fr: 'Fais glisser les groupes et les entrées pour les trier. Un groupe dont une personne ne peut voir aucune entrée disparaît pour elle. Sans groupe, l’application affiche son menu par défaut.',
        },
        components: {
          RowLabel:
            '@/features/payload-cms/payload-cms/components/app-menu-row-label#GroupRowLabel',
        },
      },
      fields: [
        {
          name: 'heading',
          type: 'select',
          required: true,
          defaultValue: 'custom',
          label: { en: 'Heading', de: 'Überschrift', fr: 'Titre' },
          options: [
            ...Object.entries(APP_MENU_HEADINGS).map(([value, label]) => ({ value, label })),
            {
              value: 'custom',
              label: { en: 'Own heading', de: 'Eigene Überschrift', fr: 'Titre personnalisé' },
            },
            {
              value: 'none',
              label: { en: 'No heading', de: 'Keine Überschrift', fr: 'Sans titre' },
            },
          ],
        },
        {
          name: 'title',
          type: 'text',
          localized: true,
          required: true,
          label: { en: 'Own heading', de: 'Eigene Überschrift', fr: 'Titre personnalisé' },
          admin: {
            condition: (_, siblingData) => siblingData['heading'] === 'custom',
            description: {
              en: 'French and English fall back to German.',
              de: 'Französisch und Englisch fallen auf Deutsch zurück.',
              fr: 'Le français et l’anglais se rabattent sur l’allemand.',
            },
          },
        },
        entriesField,
      ],
    },
  ],
};
