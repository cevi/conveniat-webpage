import { environmentVariables } from '@/config/environment-variables';
import {
  DEFAULT_MAXIMUM_RANGES,
  DEFAULT_MINIMUM_DAYS,
} from '@/features/payload-cms/components/form/utils/date-slots';
import { MATERIAL_LIST_MAX_QUANTITY } from '@/features/payload-cms/components/form/utils/material-list';
import { RESSORT_OPTIONS } from '@/features/payload-cms/constants/ressort-options';
import { minimalEditorFeatures } from '@/features/payload-cms/payload-cms/plugins/lexical-editor';
import { patchRichTextLinkHook } from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import { defaultEditorLexicalConfig, lexicalEditor } from '@payloadcms/richtext-lexical';
import type { Block, BlocksField, Field, Tab, TextFieldSingleValidation } from 'payload';

/**
 * validate that the field name is lowercase, no special characters, and not empty
 */
const formNameValidation: TextFieldSingleValidation = (value, options) => {
  const localeString = options.req.i18n.language;
  if (value === null || value === undefined || value.trim() === '') {
    return getValidationMessage(localeString, {
      en: 'Name is required',
      de: 'Name ist erforderlich',
      fr: 'Le nom est requis',
    });
  }
  if (value !== value.toLowerCase()) {
    return getValidationMessage(localeString, {
      en: 'Name must be lowercase',
      de: 'Name muss kleingeschrieben sein',
      fr: 'Le nom doit être en minuscules',
    });
  }
  if (/[^a-z0-9_]/.test(value)) {
    return getValidationMessage(localeString, {
      en: 'Name can only contain lowercase letters, numbers, and underscores',
      de: 'Name darf nur Kleinbuchstaben, Zahlen und Unterstriche enthalten',
      fr: 'Le nom ne peut contenir que des lettres minuscules, des chiffres et des traits de soulignement',
    });
  }
  return true;
};

/** Same rules as {@link formNameValidation}, but an empty value is allowed. */
const optionalFormNameValidation: TextFieldSingleValidation = (value, options) =>
  value === null || value === undefined || value === '' ? true : formNameValidation(value, options);

const validateRegex: TextFieldSingleValidation = (value, options) => {
  const localeString = options.req.i18n.language;
  if (value == undefined) return true; // allow empty values
  try {
    new RegExp(value);
    return true;
  } catch {
    return getValidationMessage(localeString, {
      en: 'Invalid regular expression',
      de: 'Ungültiger regulärer Ausdruck',
      fr: 'Expression régulière invalide',
    });
  }
};

const placementField = (defaultValue: 'sidebar' | 'main' = 'sidebar'): Field => ({
  name: 'placement',
  type: 'select',
  label: 'Layout Placement (Split Layout only)',
  defaultValue,
  options: [
    { label: 'Sidebar (Left)', value: 'sidebar' },
    { label: 'Main (Right)', value: 'main' },
  ],
  admin: {
    description: 'Where this field is rendered when "Split" layout is selected for the section.',
    width: '50%',
  },
});

const formCheckboxBlock: Block = {
  slug: 'checkbox',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-checkbox-field.png', alt: 'Checkbox field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Checkbox Field',
            de: 'Checkbox Feld',
            fr: 'Champ Checkbox',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'richText',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
          editor: lexicalEditor({
            features: [...minimalEditorFeatures],
            lexical: defaultEditorLexicalConfig,
          }),
          hooks: patchRichTextLinkHook,
        },
      ],
    },
    { name: 'required', type: 'checkbox', label: 'Required', admin: { width: '50%' } },
    { name: 'defaultValue', type: 'checkbox', label: 'Default Value', admin: { width: '50%' } },
    {
      name: 'highlighted',
      type: 'checkbox',
      label: 'Hervorgehoben / Highlighted',
      admin: { width: '50%' },
    },
    placementField(),
  ],
  labels: { plural: 'Checkbox Fields', singular: 'Checkbox' },
};

const formDateBlock: Block = {
  slug: 'date',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-date-field.png', alt: 'Date field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Date Field',
            de: 'Datum Feld',
            fr: 'Champ Date',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'defaultValue',
      type: 'date',
      label: 'Default Value',
    },
    {
      name: 'required',
      type: 'checkbox',
      label: 'Required',
    },
    placementField(),
  ],
};

const formCountryBlock: Block = {
  slug: 'country',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-country-field.png', alt: 'Country field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Country Field',
            de: 'Länderfeld',
            fr: 'Champ Pays',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'required',
      type: 'checkbox',
      label: 'Required',
    },
    placementField(),
  ],
  labels: { plural: 'Country Fields', singular: 'Country' },
};

/**
 * Asks for a phone number with its country code. The number is checked and stored in its
 * international form, so the block needs neither a pattern nor a placeholder.
 */
const formPhoneBlock: Block = {
  slug: 'phone',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-phone-field.png', alt: 'Phone field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Phone Number',
            de: 'Telefonnummer',
            fr: 'Numéro de téléphone',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'required',
      type: 'checkbox',
      label: 'Required',
    },
    placementField(),
  ],
  labels: { plural: 'Phone Numbers', singular: 'Phone Number' },
};

const formEmailBlock: Block = {
  slug: 'email',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-email-field.png', alt: 'Email field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Email Field',
            de: 'E-Mail Feld',
            fr: 'Champ Email',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    { name: 'placeholder', type: 'text', label: 'Placeholder', localized: true },
    {
      name: 'required',
      type: 'checkbox',
      label: 'Required',
    },
    placementField(),
  ],
  labels: { plural: 'Email Fields', singular: 'Email' },
};

const formRichTextBlock: Block = {
  slug: 'message',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-message-block.png', alt: 'Message block' },
    },
  },
  fields: [
    {
      name: 'message',
      type: 'richText',
      localized: true,
      hooks: patchRichTextLinkHook,
    },
    {
      name: 'collapsibleTitle',
      type: 'text',
      localized: true,
      label: {
        en: 'Collapsible title',
        de: 'Titel zum Aufklappen',
        fr: 'Titre dépliable',
      },
      admin: {
        description: {
          en: 'Optional. With a title, the message starts folded under it, like an accordion on a page, e.g. for criteria someone only needs now and then.',
          de: 'Optional. Mit einem Titel ist die Nachricht darunter zugeklappt, wie ein Akkordeon auf einer Seite, z.B. für Kriterien, die man nur ab und zu braucht.',
          fr: 'Facultatif. Avec un titre, le message est replié dessous, comme un accordéon sur une page, p. ex. pour des critères dont on n’a besoin que de temps en temps.',
        },
      },
    },
  ],
  labels: { plural: 'Message Blocks', singular: 'Message' },
};

const formNumberBlock: Block = {
  slug: 'number',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-number-field.png', alt: 'Number field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Number Field',
            de: 'Zahlenfeld',
            fr: 'Champ Numérique',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'defaultValue',
      type: 'number',
      admin: { width: '50%' },
      label: 'Default Value',
    },
    { name: 'placeholder', type: 'text', label: 'Placeholder', localized: true },
    { name: 'required', type: 'checkbox', label: 'Required' },
    placementField(),
  ],
  labels: { plural: 'Number Fields', singular: 'Number' },
};

const formSelectBlock: Block = {
  slug: 'select',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-select-field.png', alt: 'Select field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Select Field',
            de: 'Auswahlfeld',
            fr: 'Champ Sélection',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'defaultValue',
      type: 'text',
      admin: { width: '50%' },
      label: 'Default Value',
      localized: true,
    },
    {
      type: 'row',
      fields: [{ name: 'placeholder', type: 'text', label: 'Placeholder', localized: true }],
    },
    {
      type: 'checkbox',
      name: 'allowMultiple',
      label: 'Allow Multiple Selection',
    },
    {
      name: 'optionType',
      type: 'radio',
      options: [
        { label: 'Select Dropdown', value: 'dropdown' },
        { label: 'Select Cards', value: 'cards' },
        { label: 'Radio Boxes', value: 'radio' },
      ],
      defaultValue: 'dropdown',
      admin: {
        description: {
          de: 'Wählen Sie aus, ob die Optionen als Dropdown, Auswahlkästchen oder Radioknöpfe angezeigt werden sollen.',
          en: 'Choose whether the options should be displayed as a dropdown, cards boxes, or radio buttons.',
          fr: 'Choisissez si les options doivent être affichées sous forme de liste déroulante, de cases à cocher ou de boutons radio.',
        },
      },
    },
    {
      name: 'options',
      type: 'array',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'value',
              type: 'text',
              admin: { width: '50%' },
              label: 'Name (lowercase, no special characters)',
              required: true,
            },
            {
              name: 'label',
              type: 'text',
              admin: { width: '50%' },
              label: 'Label',
              localized: true,
              required: true,
            },
          ],
        },
      ],
      label: 'Select Attribute Options',
      labels: { plural: 'Options', singular: 'Option' },
    },
    { name: 'required', type: 'checkbox', label: 'Required' },
    placementField(),
  ],
  labels: { plural: 'Select Fields', singular: 'Select' },
};

const formTextBlock: Block = {
  slug: 'text',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-text-field.png', alt: 'Text field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Text Field',
            de: 'Textfeld',
            fr: 'Champ Texte',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'placeholder', type: 'text', label: 'Placeholder', localized: true },
        {
          name: 'defaultValue',
          type: 'text',
          admin: { width: '50%' },
          label: 'Default Value',
          localized: true,
        },
      ],
    },

    {
      type: 'group',
      label: 'Input Validation',
      fields: [
        {
          name: 'required',
          type: 'checkbox',
          label: 'Required',
          admin: {
            description: 'Required field',
          },
        },
        {
          name: 'inputValidation',
          type: 'text',
          label: 'Input Validation (Regex)',
          admin: {
            description:
              'Use a regular expression to validate the input. For example, "^[a-zA-Z0-9]+$" will only allow alphanumeric characters.',
          },
          validate: validateRegex,
        },
        {
          name: 'inputValidationErrorMessage',
          type: 'text',
          label: 'Input Validation Error Message',
          localized: true,
          admin: {
            description:
              'Custom error message to display when the input does not match the validation regex.',
          },
        },
      ],
    },
    placementField(),
  ],
  labels: { plural: 'Text Fields', singular: 'Text' },
};

const formTextareaBlock: Block = {
  slug: 'textarea',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-textarea-field.png', alt: 'Textarea field' },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Text Area Field',
            de: 'Textbereich Feld',
            fr: 'Champ Zone de Texte',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'placeholder', type: 'text', label: 'Placeholder', localized: true },
        {
          name: 'defaultValue',
          type: 'text',
          admin: { width: '50%' },
          label: 'Default Value',
          localized: true,
        },
      ],
    },
    { name: 'required', type: 'checkbox', label: 'Required' },
    placementField(),
  ],
  labels: { plural: 'Text Area Fields', singular: 'Text Area' },
};

const formCeviDatabaseLoginBlock: Block = {
  slug: 'ceviDbLogin',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/form-cevi-db-login-field.png',
        alt: 'Cevi.DB login field',
      },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Login with Cevi.DB',
            de: 'Login mit Cevi.DB',
            fr: 'Connexion avec Cevi.DB',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },

    {
      name: 'saveField',
      type: 'select',
      label: 'Save Field',
      defaultValue: 'email',
      options: [
        { label: 'Name', value: 'name' },
        { label: 'UUID', value: 'uuid' },
        { label: 'Email', value: 'email' },
        { label: 'Nickname', value: 'nickname' },
      ],
      admin: {
        description: 'Which field from the user should be saved.',
      },
    },
    {
      name: 'required',
      type: 'checkbox',
      label: 'Required',
      defaultValue: false,
      admin: {
        description: 'If checked, the user must log in to proceed.',
      },
    },
    {
      name: 'fieldMapping',
      type: 'array',
      label: 'Field Mapping',
      admin: {
        description: 'Map session/JWT fields to form fields for auto-filling.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'jwtField',
              type: 'select',
              label: 'JWT Field',
              required: true,
              admin: { width: '50%' },
              options: [
                { label: 'Name', value: 'name' },
                { label: 'First Name', value: 'firstName' },
                { label: 'Last Name', value: 'lastName' },
                { label: 'Email', value: 'email' },
                { label: 'Nickname', value: 'nickname' },
                { label: 'UUID', value: 'uuid' },
                { label: 'Cevi.DB UUID', value: 'cevi_db_uuid' },
              ],
            },
            {
              name: 'formField',
              type: 'text',
              label: 'Form Field Name',
              required: true,
              admin: { width: '50%' },
            },
          ],
        },
      ],
    },
    placementField(),
  ],
  labels: { plural: 'Cevi.DB Login Blocks', singular: 'Cevi.DB Login' },
};

const formJobSelectionBlock: Block = {
  slug: 'jobSelection',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/form-job-selection-field.png',
        alt: 'Job selection field',
      },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Job Selection',
            de: 'Job Auswahl',
            fr: 'Sélection de Job',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'dateRangeCategory',
      type: 'select',
      required: true,
      options: [
        { label: 'Aufbaulager Infrastruktur', value: 'setup' },
        { label: 'Hauptlager', value: 'main' },
        { label: 'Abbaulager Infrastruktur', value: 'teardown' },
      ],
      label: {
        en: 'Date Range Category',
        de: 'Zeitraum Kategorie',
        fr: 'Catégorie de période',
      },
      admin: {
        description: {
          en: 'Filter jobs by this category.',
          de: 'Jobs nach einer Kategorie filtern.',
          fr: 'Filtrer les jobs par une catégorie.',
        },
      },
    },
    {
      name: 'category',
      type: 'select',
      options: RESSORT_OPTIONS,
      label: {
        en: 'Job Category',
        de: 'Job Kategorie',
        fr: 'Catégorie de job',
      },
      admin: {
        description: {
          en: 'Optionally filter jobs by this category.',
          de: 'Jobs optional nach dieser Kategorie filtern.',
          fr: 'Filtrer éventuellement les jobs par cette catégorie.',
        },
      },
    },
    { name: 'required', type: 'checkbox', label: 'Required' },
  ],
  labels: { plural: 'Job Selection Blocks', singular: 'Job Selection' },
};

const formHofSelectionBlock: Block = {
  slug: 'hofSelection',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/form-hof-selection-field.png',
        alt: 'Hof selection field',
      },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Hof Selection',
            de: 'Hof Auswahl',
            fr: 'Sélection du Hof',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    { name: 'required', type: 'checkbox', label: 'Required' },
    placementField(),
  ],
  labels: { plural: 'Hof Selection Blocks', singular: 'Hof Selection' },
};

/**
 * The whole Besuchstag choice in one field, since each answer limits the next: whom the visitors
 * come to see, the Hof and with it the day (or a day picked by visitors without a Hof), how many
 * persons come and whether they have lunch at the camp. Choices without enough free places for
 * the persons are disabled.
 */
const formVisitDaySelectionBlock: Block = {
  slug: 'visitDaySelection',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/form-visit-day-selection-field.png',
        alt: 'Visit day selection field',
      },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Visiting Day Hof',
            de: 'Besuchstag Hof',
            fr: 'Hof de la journée des visites',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'personCountField',
          type: 'text',
          label: {
            en: 'Answer with the number of persons',
            de: 'Antwort mit der Anzahl Personen',
            fr: 'Réponse avec le nombre de personnes',
          },
          validate: formNameValidation,
          required: true,
          defaultValue: 'anzahl_personen',
          admin: {
            width: '50%',
            description: {
              en: 'Each person takes one place. With a maximum set below, the field asks how many persons come and stores the number under this name, e.g. for a field shown only for 2 persons. Without one, this is the name of the form’s own field asking for it.',
              de: 'Jede Person belegt einen Platz. Mit einem Höchstwert unten fragt das Feld selbst, wie viele Personen kommen, und speichert die Zahl unter diesem Namen, z.B. für ein Feld, das nur bei 2 Personen erscheint. Ohne ist es der Name des eigenen Formularfelds, das danach fragt.',
              fr: 'Chaque personne occupe une place. Avec un maximum ci-dessous, le champ demande combien de personnes viennent et enregistre le nombre sous ce nom, p. ex. pour un champ affiché seulement pour 2 personnes. Sans maximum, c’est le nom du champ du formulaire qui le demande.',
            },
          },
        },
        {
          name: 'dayField',
          type: 'text',
          label: {
            en: 'Answer with the day',
            de: 'Antwort mit dem Tag',
            fr: 'Réponse avec le jour',
          },
          validate: formNameValidation,
          required: true,
          defaultValue: 'besuchstag',
          admin: {
            width: '50%',
            description: {
              en: 'The day is stored under this name, so an email can name it, e.g. {{besuchstag}}.',
              de: 'Der Tag wird unter diesem Namen gespeichert, damit ihn eine E-Mail nennen kann, z.B. {{besuchstag}}.',
              fr: 'Le jour est enregistré sous ce nom, pour qu’un e-mail puisse le citer, p. ex. {{besuchstag}}.',
            },
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'registrationNumberField',
          type: 'text',
          label: {
            en: 'Answer with the registration number',
            de: 'Antwort mit der Anmeldenummer',
            fr: 'Réponse avec le numéro d’inscription',
          },
          validate: formNameValidation,
          required: true,
          defaultValue: 'anmeldenummer',
          admin: {
            width: '50%',
            description: {
              en: 'Every registration gets a number like 5321-B007: the Cevi.DB event of the Hof and its counter, EXT-B007 without a Hof. Stored under this name for the email, e.g. {{anmeldenummer}}.',
              de: 'Jede Anmeldung erhält eine Nummer wie 5321-B007: der Cevi.DB-Anlass des Hofs und sein Zähler, EXT-B007 ohne Hof. Unter diesem Namen gespeichert für die E-Mail, z.B. {{anmeldenummer}}.',
              fr: 'Chaque inscription reçoit un numéro comme 5321-B007 : l’événement Cevi.DB du Hof et son compteur, EXT-B007 sans Hof. Enregistré sous ce nom pour l’e-mail, p. ex. {{anmeldenummer}}.',
            },
          },
        },
        {
          name: 'lunchField',
          type: 'text',
          label: {
            en: 'Answer with the lunch choice',
            de: 'Antwort mit dem Mittagessen',
            fr: 'Réponse avec le repas de midi',
          },
          validate: optionalFormNameValidation,
          defaultValue: 'mittagessen',
          admin: {
            width: '50%',
            description: {
              en: 'The field asks whether the visitors have lunch at the camp and stores "ja" or "nein" under this name, e.g. for a section shown only with lunch. Each kind has its own places. Empty: no question, everybody with lunch.',
              de: 'Das Feld fragt, ob die Besuchenden im Lager zu Mittag essen, und speichert «ja» oder «nein» unter diesem Namen, z.B. für einen Abschnitt, der nur mit Mittagessen erscheint. Beide haben eigene Plätze. Leer: keine Frage, alle mit Mittagessen.',
              fr: 'Le champ demande si les visiteurs mangent à midi au camp et enregistre « ja » ou « nein » sous ce nom, p. ex. pour une section affichée seulement avec repas. Chacun a ses propres places. Vide : pas de question, tout le monde avec repas.',
            },
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'visitorTypeField',
          type: 'text',
          label: {
            en: 'Answer with whom they visit',
            de: 'Antwort, wen sie besuchen',
            fr: 'Réponse sur qui ils visitent',
          },
          validate: optionalFormNameValidation,
          defaultValue: 'besuch',
          admin: {
            width: '50%',
            description: {
              en: 'The field first asks whether the visitors come to see a child at the camp or come without a connection to an Abteilung, and stores "kind" or "extern" under this name. Only the former choose the Abteilung, only the latter the day. Empty: the Abteilung list offers "no connection" as its last entry.',
              de: 'Das Feld fragt zuerst, ob die Besuchenden ein Kind im Lager besuchen oder ohne Bezug zu einer Abteilung kommen, und speichert «kind» oder «extern» unter diesem Namen. Nur die einen wählen die Abteilung, nur die anderen den Tag. Leer: die Liste der Abteilungen bietet «kein Bezug» als letzten Eintrag.',
              fr: 'Le champ demande d’abord si les visiteurs viennent voir un enfant au camp ou viennent sans lien avec une Abteilung, et enregistre « kind » ou « extern » sous ce nom. Seuls les premiers choisissent l’Abteilung, seuls les seconds le jour. Vide : la liste des Abteilungen propose « aucun lien » en dernier.',
            },
          },
        },
        {
          name: 'childNameField',
          type: 'text',
          label: {
            en: 'Answer with the name of the child',
            de: 'Antwort mit dem Namen des Kindes',
            fr: 'Réponse avec le nom de l’enfant',
          },
          validate: optionalFormNameValidation,
          defaultValue: 'teilnehmende_person',
          admin: {
            width: '50%',
            description: {
              en: 'Visitors of a child may give its name, which is stored under this name, e.g. {{teilnehmende_person}}. Empty: not asked.',
              de: 'Wer ein Kind besucht, kann dessen Namen angeben; er wird unter diesem Namen gespeichert, z.B. {{teilnehmende_person}}. Leer: wird nicht gefragt.',
              fr: 'Qui visite un enfant peut donner son nom, enregistré sous ce nom, p. ex. {{teilnehmende_person}}. Vide : pas demandé.',
            },
          },
        },
      ],
    },
    {
      name: 'maxPersons',
      type: 'number',
      min: 1,
      max: 10,
      defaultValue: 2,
      label: {
        en: 'Persons per registration at most',
        de: 'Höchstens Personen pro Anmeldung',
        fr: 'Personnes par inscription au maximum',
      },
      admin: {
        width: '50%',
        description: {
          en: 'The field asks for the number of persons, from 1 up to this. Empty: the form asks in a field of its own.',
          de: 'Das Feld fragt nach der Anzahl Personen, von 1 bis zu dieser Zahl. Leer: das Formular fragt in einem eigenen Feld.',
          fr: 'Le champ demande le nombre de personnes, de 1 jusqu’à ce nombre. Vide : le formulaire le demande dans un champ à part.',
        },
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'childCountField',
          type: 'text',
          label: {
            en: 'Answer with the number of children under 6',
            de: 'Antwort mit der Anzahl Kinder unter 6',
            fr: 'Réponse avec le nombre d’enfants de moins de 6 ans',
          },
          validate: optionalFormNameValidation,
          defaultValue: 'anzahl_kinder',
          admin: {
            width: '50%',
            description: {
              en: 'Besides the persons, the field offers to add children under 6, up to five. Each takes a place and pays the entry and lunch, but no SBB day pass. Stored under this name, e.g. {{anzahl_kinder}}; they follow the persons as person 2, 3 and so on. Empty: not offered.',
              de: 'Neben den Personen bietet das Feld an, Kinder unter 6 hinzuzufügen, bis zu fünf. Jedes belegt einen Platz und zahlt Eintritt und Mittagessen, aber keine SBB-Tageskarte. Unter diesem Namen gespeichert, z.B. {{anzahl_kinder}}; sie folgen den Personen als Person 2, 3 usw. Leer: wird nicht angeboten.',
              fr: 'En plus des personnes, le champ propose d’ajouter des enfants de moins de 6 ans, jusqu’à cinq. Chacun occupe une place et paie l’entrée et le repas, mais pas de carte journalière CFF. Enregistré sous ce nom, p. ex. {{anzahl_kinder}} ; ils suivent les personnes comme personne 2, 3, etc. Vide : pas proposé.',
            },
          },
        },
        {
          name: 'mealField',
          type: 'text',
          label: {
            en: 'Answer with the eating habits, per person',
            de: 'Antwort mit den Essgewohnheiten, pro Person',
            fr: 'Réponse avec les habitudes alimentaires, par personne',
          },
          validate: optionalFormNameValidation,
          defaultValue: 'essen',
          admin: {
            width: '50%',
            description: {
              en: 'With lunch, the field asks each person and each child what they eat: meat, vegetarian or lactose-free (vegetarian). Stored as essen_1, essen_2 and so on. Empty: not asked.',
              de: 'Mit Mittagessen fragt das Feld jede Person und jedes Kind nach den Essgewohnheiten: Fleisch, Vegi oder Laktosefrei (Vegi). Gespeichert als essen_1, essen_2 usw. Leer: wird nicht gefragt.',
              fr: 'Avec repas, le champ demande à chaque personne et à chaque enfant ce qu’ils mangent : viande, végétarien ou sans lactose (végétarien). Enregistré comme essen_1, essen_2, etc. Vide : pas demandé.',
            },
          },
        },
      ],
    },
    {
      type: 'collapsible',
      label: { en: 'Bill', de: 'Rechnung', fr: 'Facture' },
      admin: {
        initCollapsed: true,
        description: {
          en: 'Every registration gets a QR bill by email, in the language of the form. These answers fill in its address; prices and texts are in «Besuchstag · Rechnungseinstellungen».',
          de: 'Jede Anmeldung erhält per E-Mail eine QR-Rechnung in der Sprache des Formulars. Diese Antworten füllen ihre Adresse; Preise und Texte stehen in «Besuchstag · Rechnungseinstellungen».',
          fr: 'Chaque inscription reçoit une facture QR par e-mail, dans la langue du formulaire. Ces réponses remplissent son adresse ; prix et textes sont dans « Journée des visites · Réglages des factures ».',
        },
      },
      fields: [
        {
          name: 'issuesBill',
          type: 'checkbox',
          defaultValue: true,
          label: {
            en: 'Send a QR bill',
            de: 'QR-Rechnung verschicken',
            fr: 'Envoyer une facture QR',
          },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'billFirstNameField',
              type: 'text',
              label: {
                en: 'Answer with the first name',
                de: 'Antwort mit dem Vornamen',
                fr: 'Réponse avec le prénom',
              },
              validate: optionalFormNameValidation,
              defaultValue: 'vorname',
              admin: { width: '33%' },
            },
            {
              name: 'billLastNameField',
              type: 'text',
              label: {
                en: 'Answer with the last name',
                de: 'Antwort mit dem Nachnamen',
                fr: 'Réponse avec le nom',
              },
              validate: optionalFormNameValidation,
              defaultValue: 'nachname',
              admin: { width: '33%' },
            },
            {
              name: 'billEmailField',
              type: 'text',
              label: {
                en: 'Answer with the email',
                de: 'Antwort mit der E-Mail',
                fr: 'Réponse avec l’e-mail',
              },
              validate: optionalFormNameValidation,
              defaultValue: 'email',
              admin: { width: '33%' },
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'billStreetField',
              type: 'text',
              label: {
                en: 'Answer with the street',
                de: 'Antwort mit der Strasse',
                fr: 'Réponse avec la rue',
              },
              validate: optionalFormNameValidation,
              defaultValue: 'strasse',
              admin: { width: '33%' },
            },
            {
              name: 'billPostalCodeField',
              type: 'text',
              label: {
                en: 'Answer with the postal code',
                de: 'Antwort mit der PLZ',
                fr: 'Réponse avec le NPA',
              },
              validate: optionalFormNameValidation,
              defaultValue: 'plz',
              admin: { width: '33%' },
            },
            {
              name: 'billCityField',
              type: 'text',
              label: {
                en: 'Answer with the city',
                de: 'Antwort mit dem Ort',
                fr: 'Réponse avec la localité',
              },
              validate: optionalFormNameValidation,
              defaultValue: 'ort',
              admin: { width: '33%' },
            },
          ],
        },
        {
          name: 'travelPassField',
          type: 'text',
          label: {
            en: 'Answer with the travel pass, per person',
            de: 'Antwort mit dem ÖV-Abo, pro Person',
            fr: 'Réponse avec l’abonnement, par personne',
          },
          validate: optionalFormNameValidation,
          defaultValue: 'oev_abo',
          admin: {
            description: {
              en: 'The field asks each person whether they get the SBB day pass or why not: staying in the Goms with or without the train, GA or Junior travelcard, under 6 or another agreed case; for a child it is under 6. Stored as oev_abo_1, oev_abo_2 and so on, and counted per address in the export of the rail tickets. Empty: not asked, everybody with the day pass.',
              de: 'Das Feld fragt jede Person, ob sie die SBB-Tageskarte erhält oder weshalb nicht: Übernachtung im Goms mit oder ohne Zug, GA oder Junior-Karte, unter 6 oder ein abgesprochener Fall; bei einem Kind ist es unter 6. Gespeichert als oev_abo_1, oev_abo_2 usw. und im Export der SBB-Billette pro Adresse gezählt. Leer: wird nicht gefragt, alle mit Tageskarte.',
              fr: 'Le champ demande à chaque personne si elle reçoit la carte journalière CFF ou pourquoi pas : nuit dans la vallée de Conches avec ou sans train, AG ou carte Junior, moins de 6 ans ou un autre cas convenu ; pour un enfant, c’est moins de 6 ans. Enregistré comme oev_abo_1, oev_abo_2, etc. et compté par adresse dans l’export des billets CFF. Vide : pas demandé, tout le monde avec la carte.',
            },
          },
        },
      ],
    },
    { name: 'required', type: 'checkbox', label: 'Required', defaultValue: true },
    placementField(),
  ],
  labels: { plural: 'Visiting Day Hof Blocks', singular: 'Visiting Day Hof' },
};

const formDateSlotSelectionBlock: Block = {
  slug: 'dateSlotSelection',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/form-date-slot-selection-field.png',
        alt: 'Date slot selection field',
      },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Date Slot Selection',
            de: 'Zeitfenster-Auswahl',
            fr: 'Sélection de créneau',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'startDate',
          type: 'date',
          required: true,
          label: {
            en: 'First Day',
            de: 'Erster Tag',
            fr: 'Premier jour',
          },
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' },
            description: {
              en: 'First day a helper can mark.',
              de: 'Erster Tag, den eine helfende Person markieren kann.',
              fr: "Premier jour qu'une personne bénévole peut marquer.",
            },
          },
        },
        {
          name: 'endDate',
          type: 'date',
          required: true,
          label: {
            en: 'Last Day',
            de: 'Letzter Tag',
            fr: 'Dernier jour',
          },
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' },
            description: {
              en: 'Last day a helper can mark.',
              de: 'Letzter Tag, den eine helfende Person markieren kann.',
              fr: "Dernier jour qu'une personne bénévole peut marquer.",
            },
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'minDays',
          type: 'number',
          min: 1,
          defaultValue: DEFAULT_MINIMUM_DAYS,
          label: {
            en: 'Minimum Days',
            de: 'Mindestanzahl Tage',
            fr: 'Nombre minimum de jours',
          },
          admin: { width: '50%' },
        },
        {
          name: 'maxDays',
          type: 'number',
          min: 1,
          label: {
            en: 'Maximum Days',
            de: 'Höchstanzahl Tage',
            fr: 'Nombre maximum de jours',
          },
          admin: {
            width: '50%',
            description: {
              en: 'Leave empty to allow any length up to the last day.',
              de: 'Leer lassen, um jede Länge bis zum letzten Tag zu erlauben.',
              fr: "Laisser vide pour autoriser toute durée jusqu'au dernier jour.",
            },
          },
        },
      ],
    },
    {
      name: 'maxRanges',
      type: 'number',
      min: 1,
      defaultValue: DEFAULT_MAXIMUM_RANGES,
      label: {
        en: 'Maximum Number of Slots',
        de: 'Höchstanzahl Zeitfenster',
        fr: 'Nombre maximum de créneaux',
      },
      admin: {
        description: {
          en: 'How many separate slots a helper may mark. Each one respects the minimum and maximum days, and slots cannot touch.',
          de: 'Wie viele getrennte Zeitfenster eine helfende Person markieren kann. Jedes hält die Mindest- und Höchstanzahl Tage ein, und Zeitfenster dürfen nicht aneinandergrenzen.',
          fr: 'Combien de créneaux distincts une personne bénévole peut marquer. Chacun respecte le nombre minimum et maximum de jours, et les créneaux ne peuvent pas se toucher.',
        },
      },
    },
    {
      name: 'ressortName',
      type: 'text',
      validate: optionalFormNameValidation,
      label: {
        en: 'Ressort Wish — Field Name (leave empty to not ask)',
        de: 'Ressortwunsch — Feldname (leer lassen, um nicht zu fragen)',
        fr: 'Souhait de département — nom du champ (laisser vide pour ne pas demander)',
      },
      admin: {
        description: {
          en: 'Asks which area the helper would like to support, alongside the slot. The choices are the Ressorts, named by their area of work so helpers never read "Ressort", minus the Ressorts that take helpers only for a concrete job, plus "General helper".',
          de: 'Fragt zusätzlich zum Zeitfenster, in welchem Bereich die helfende Person mithelfen möchte. Zur Auswahl stehen die Ressorts, benannt nach ihrem Arbeitsbereich, damit Helfende nie «Ressort» lesen, ohne die Ressorts, die Helfende nur für einen konkreten Job aufnehmen, und zusätzlich «Allgemein helfende Person».',
          fr: 'Demande, en plus du créneau, dans quel domaine la personne souhaite aider. Les choix sont les départements, nommés d’après leur domaine de travail pour que les bénévoles ne lisent jamais « département », sans ceux qui n’accueillent des bénévoles que pour un job concret, plus « Bénévole polyvalent·e ».',
        },
      },
    },
    {
      name: 'ressortLabel',
      type: 'text',
      localized: true,
      label: {
        en: 'Ressort Wish — Label',
        de: 'Ressortwunsch — Beschriftung',
        fr: 'Souhait de département — libellé',
      },
      admin: {
        condition: (_, siblingData) =>
          typeof siblingData['ressortName'] === 'string' && siblingData['ressortName'] !== '',
      },
    },
    {
      name: 'ressortRequired',
      type: 'checkbox',
      label: {
        en: 'Ressort Wish — Required',
        de: 'Ressortwunsch — Pflichtfeld',
        fr: 'Souhait de département — obligatoire',
      },
      admin: {
        condition: (_, siblingData) =>
          typeof siblingData['ressortName'] === 'string' && siblingData['ressortName'] !== '',
      },
    },
    { name: 'required', type: 'checkbox', label: 'Required' },
    placementField('main'),
  ],
  labels: { plural: 'Date Slot Selection Blocks', singular: 'Date Slot Selection' },
};

const formFileUploadBlock: Block = {
  slug: 'fileUpload',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/form-file-upload-field.png',
        alt: 'File upload field',
      },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'File Upload Field',
            de: 'Datei Upload Feld',
            fr: 'Champ de téléversement de fichier',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'allowedFileTypes',
          type: 'select',
          label: {
            en: 'Allowed File Types',
            de: 'Erlaubte Dateitypen',
            fr: 'Types de fichiers autorisés',
          },
          defaultValue: 'all',
          options: [
            { label: 'All File Types (*)', value: 'all' },
            { label: 'PDF Documents (.pdf)', value: 'pdf' },
            { label: 'Images (.png, .jpg, .jpeg, .webp, .gif)', value: 'images' },
            { label: 'Documents (.pdf, .doc, .docx, .xls, .xlsx, .txt)', value: 'documents' },
            { label: 'Custom File Extensions', value: 'custom' },
          ],
          admin: { width: '50%' },
        },
        {
          name: 'customAllowedFileTypes',
          type: 'text',
          label: {
            en: 'Custom File Extensions (e.g. .pdf,.png,.docx)',
            de: 'Benutzerdefinierte Dateiendungen (z.B. .pdf,.png,.docx)',
            fr: 'Extensions de fichier personnalisées (ex. .pdf,.png,.docx)',
          },
          admin: {
            width: '50%',
            condition: (_, siblingData) => siblingData['allowedFileTypes'] === 'custom',
          },
        },
      ],
    },
    {
      name: 'allowMultiple',
      type: 'checkbox',
      label: {
        en: 'Allow Multiple Files',
        de: 'Mehrere Dateien erlauben',
        fr: 'Autoriser plusieurs fichiers',
      },
    },
    { name: 'required', type: 'checkbox', label: 'Required' },
    placementField(),
  ],
  labels: { plural: 'File Upload Fields', singular: 'File Upload' },
};

const formMaterialListBlock: Block = {
  slug: 'materialList',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/form-material-list-field.png',
        alt: 'Material list field',
      },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Material List',
            de: 'Materialliste',
            fr: 'Liste de matériel',
          },
        },
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          label: 'Name (lowercase, no special characters)',
          validate: formNameValidation,
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'label',
          required: true,
          type: 'text',
          label: 'Label',
          localized: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'items',
      type: 'array',
      required: true,
      label: { en: 'Material', de: 'Material', fr: 'Matériel' },
      labels: {
        singular: { en: 'Material', de: 'Material', fr: 'Matériel' },
        plural: { en: 'Material', de: 'Material', fr: 'Matériel' },
      },
      admin: {
        description: {
          en: 'One line per material, asked as a quantity. A line removed later keeps its name in the orders already handed in.',
          de: 'Eine Zeile pro Material, gefragt wird die Menge. Eine später gelöschte Zeile bleibt in bereits abgegebenen Bestellungen unter ihrem Namen erhalten.',
          fr: 'Une ligne par matériel, demandée en quantité. Une ligne supprimée plus tard garde son nom dans les commandes déjà passées.',
        },
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'name',
              type: 'text',
              required: true,
              localized: true,
              label: { en: 'Material', de: 'Material', fr: 'Matériel' },
              admin: { width: '45%' },
            },
            {
              name: 'section',
              type: 'text',
              localized: true,
              label: { en: 'Section', de: 'Rubrik', fr: 'Rubrique' },
              admin: {
                width: '35%',
                description: {
                  en: 'Optional heading the line is listed under, e.g. "Wood".',
                  de: 'Optionale Überschrift, unter der die Zeile erscheint, z.B. "Holz".',
                  fr: 'Titre facultatif sous lequel la ligne apparaît, p. ex. « Bois ».',
                },
              },
            },
            {
              name: 'step',
              type: 'number',
              min: 1,
              max: MATERIAL_LIST_MAX_QUANTITY,
              label: { en: 'Step', de: 'Schritt', fr: 'Pas' },
              admin: {
                width: '20%',
                step: 1,
                placeholder: '1',
                description: {
                  en: 'Ordered only in multiples of it, e.g. 10. Empty means 1.',
                  de: 'Bestellt wird nur ein Vielfaches davon, z.B. 10. Leer heisst 1.',
                  fr: 'Commandé seulement par multiples, p. ex. 10. Vide signifie 1.',
                },
              },
            },
          ],
        },
      ],
    },
    {
      name: 'required',
      type: 'checkbox',
      label: {
        en: 'Required (at least one material)',
        de: 'Pflichtfeld (mindestens ein Material)',
        fr: 'Obligatoire (au moins un matériel)',
      },
    },
    placementField('main'),
  ],
  labels: { plural: 'Material Lists', singular: 'Material List' },
};

/**
 * What the Hof answered in another form, read-only, so it can confirm or change it. Filled in by
 * the Hof dashboard, which knows the Hof; a form on a page shows nothing in its place.
 */
const formEarlierAnswersBlock: Block = {
  slug: 'earlierAnswers',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/form-earlier-answers-field.png',
        alt: 'Earlier answers field',
      },
    },
    components: {
      Label: {
        path: '@/features/payload-cms/payload-cms/components/form-block-label#FormBlockLabel',
        clientProps: {
          label: {
            en: 'Show earlier answer',
            de: 'Frühere Antwort anzeigen',
            fr: 'Afficher une réponse précédente',
          },
        },
      },
    },
  },
  fields: [
    {
      name: 'label',
      type: 'text',
      required: true,
      localized: true,
      label: { en: 'Heading', de: 'Titel', fr: 'Titre' },
      admin: {
        description: {
          en: 'E.g. "Your answers in the participation forecast".',
          de: 'Z.B. "Eure Angaben in der Teilnahmeprognose".',
          fr: 'P. ex. « Vos réponses dans les prévisions de participation ».',
        },
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'sourceForm',
          type: 'relationship',
          relationTo: 'forms',
          required: true,
          // only its id is needed; populated, the other form would travel along with this one
          maxDepth: 0,
          label: { en: 'Form', de: 'Formular', fr: 'Formulaire' },
          admin: {
            width: '50%',
            description: {
              en: 'Shows every submission of it that is linked to the Hof, only on the Hof dashboard.',
              de: 'Zeigt alle seine Antworten, die mit dem Hof verknüpft sind, nur im Hof-Dashboard.',
              fr: 'Affiche toutes ses réponses liées au Hof, uniquement sur le tableau de bord du Hof.',
            },
          },
        },
        {
          name: 'titleField',
          type: 'text',
          validate: optionalFormNameValidation,
          label: {
            en: 'Field naming a submission',
            de: 'Feld als Name',
            fr: 'Champ servant de nom',
          },
          admin: {
            width: '50%',
            description: {
              en: 'Optional field name of that form, e.g. the one asking for the Abteilung, when a Hof has several submissions.',
              de: 'Optionaler Feldname jenes Formulars, z.B. der nach der Abteilung fragt, wenn ein Hof mehrere Antworten hat.',
              fr: 'Nom de champ facultatif de ce formulaire, p. ex. celui qui demande l’Abteilung, si un Hof a plusieurs réponses.',
            },
          },
        },
      ],
    },
    {
      name: 'answers',
      type: 'array',
      required: true,
      label: { en: 'Answers shown', de: 'Angezeigte Antworten', fr: 'Réponses affichées' },
      labels: {
        singular: { en: 'Answer', de: 'Antwort', fr: 'Réponse' },
        plural: { en: 'Answers', de: 'Antworten', fr: 'Réponses' },
      },
      admin: {
        description: {
          en: 'Only these answers are shown. Everyone in charge of the Hof (AVP) can read them, whoever handed them in.',
          de: 'Nur diese Antworten werden angezeigt. Jede AVP des Hofs kann sie lesen, egal wer sie abgegeben hat.',
          fr: 'Seules ces réponses sont affichées. Chaque responsable du Hof (AVP) peut les lire, peu importe qui les a données.',
        },
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'field',
              type: 'text',
              required: true,
              validate: formNameValidation,
              label: {
                en: 'Field name in that form',
                de: 'Feldname in jenem Formular',
                fr: 'Nom du champ dans ce formulaire',
              },
              admin: { width: '50%' },
            },
            {
              name: 'label',
              type: 'text',
              localized: true,
              label: { en: 'Short label', de: 'Kurze Bezeichnung', fr: 'Libellé court' },
              admin: {
                width: '50%',
                description: {
                  en: 'Optional; otherwise the question as that form asks it.',
                  de: 'Optional; sonst die Frage, wie jenes Formular sie stellt.',
                  fr: 'Facultatif ; sinon la question telle que ce formulaire la pose.',
                },
              },
            },
          ],
        },
      ],
    },
    placementField(),
  ],
  labels: { plural: 'Earlier Answers', singular: 'Earlier Answers' },
};

const formBlocks: Block[] = [
  formCheckboxBlock,
  formCountryBlock,
  formEmailBlock,
  formPhoneBlock,
  formRichTextBlock,
  formNumberBlock,
  formSelectBlock,
  formTextBlock,
  formTextareaBlock,
  formDateBlock,
  formCeviDatabaseLoginBlock,
  formJobSelectionBlock,
  formHofSelectionBlock,
  formVisitDaySelectionBlock,
  formDateSlotSelectionBlock,
  formFileUploadBlock,
  formMaterialListBlock,
  formEarlierAnswersBlock,
];

/** Fields that only mean something on the Hof dashboard. */
const HOF_DASHBOARD_BLOCK_SLUGS = new Set([
  formHofSelectionBlock.slug,
  formMaterialListBlock.slug,
  formEarlierAnswersBlock.slug,
]);

/**
 * The form fields an editor is offered: the Hof dashboard's own and the Besuchstag's only where
 * they are on.
 */
const formBlockOptions: NonNullable<BlocksField['filterOptions']> = () => {
  const hidden = new Set<string>([
    ...(environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD ? [] : HOF_DASHBOARD_BLOCK_SLUGS),
    ...(environmentVariables.FEATURE_ENABLE_VISIT_DAY ? [] : [formVisitDaySelectionBlock.slug]),
  ]);
  if (hidden.size === 0) return true;
  return [...formBlocks, conditionedBlock]
    .map((block) => block.slug)
    .filter((slug) => !hidden.has(slug));
};

const conditionedBlock: Block = {
  slug: 'conditionedBlock',
  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/form-condition-block.png', alt: 'Conditioned block' },
    },
  },
  fields: [
    {
      name: 'displayCondition',
      label: 'Display Condition',
      type: 'group',
      fields: [
        {
          name: 'field',
          label: 'Field to check',
          type: 'text',
          admin: { placeholder: 'e.g. confirmationType' },
        },
        {
          name: 'value',
          label: 'Value to match',
          type: 'text',
          admin: { placeholder: 'e.g. message' },
        },
      ],
    },
    {
      type: 'blocks',
      name: 'fields',
      label: {
        en: 'Form Fields',
        de: 'Formularfelder',
        fr: 'Champs du formulaire',
      },
      blocks: formBlocks,
      filterOptions: formBlockOptions,
    },
    placementField(),
  ],
};

const formBlocksAndConditionedBlock: Block[] = [...formBlocks, conditionedBlock];

const formSection: Field = {
  type: 'group',
  name: 'formSection',
  fields: [
    {
      type: 'text',
      name: 'sectionTitle',
      label: {
        en: 'Section Title',
        de: 'Abschnitts Titel',
        fr: 'Titre de la section',
      },
      required: true,
      localized: true,
    },
    {
      name: 'layout',
      type: 'select',
      defaultValue: 'standard',
      options: [
        { label: 'Single Column Layout', value: 'standard' },
        { label: 'Two Column Layout', value: 'split' },
      ],
      label: {
        en: 'Section Layout',
        de: 'Abschnitts-Layout',
        fr: 'Disposition de la section',
      },
    },
    {
      name: 'displayCondition',
      type: 'group',
      label: {
        en: 'Display Condition',
        de: 'Anzeigebedingung',
        fr: "Condition d'affichage",
      },
      admin: {
        description: {
          en: 'Skips this whole step unless the named field of an earlier step holds the given value. Leave the field name empty to always show the step.',
          de: 'Überspringt diesen ganzen Schritt, ausser das genannte Feld aus einem früheren Schritt hat den angegebenen Wert. Feldname leer lassen, um den Schritt immer zu zeigen.',
          fr: "Saute entièrement cette étape sauf si le champ nommé d'une étape précédente a la valeur indiquée. Laisser le nom du champ vide pour toujours afficher l'étape.",
        },
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'field',
              type: 'text',
              label: {
                en: 'Field to check',
                de: 'Zu prüfendes Feld',
                fr: 'Champ à vérifier',
              },
              admin: { width: '50%', placeholder: 'e.g. anmeldeart' },
            },
            {
              name: 'value',
              type: 'text',
              label: {
                en: 'Value to match',
                de: 'Erwarteter Wert',
                fr: 'Valeur attendue',
              },
              admin: { width: '50%', placeholder: 'e.g. zeitfenster' },
            },
          ],
        },
      ],
    },
    {
      type: 'blocks',
      name: 'fields',
      label: {
        en: 'Form Fields',
        de: 'Formular-Felder',
        fr: 'Champs du formulaire',
      },
      blocks: formBlocksAndConditionedBlock,
      filterOptions: formBlockOptions,
    },
  ],
};

export const formFieldsTab: Tab = {
  label: {
    en: 'Form Fields',
    de: 'Formular-Felder',
    fr: 'Champs du formulaire',
  },
  fields: [
    {
      name: 'sections',
      label: {
        en: 'Form Sections',
        de: 'Formular-Abschnitte',
        fr: 'Sections du formulaire',
      },
      type: 'array',
      admin: {
        initCollapsed: true,
        components: {
          RowLabel:
            '@/features/payload-cms/payload-cms/components/form-section-row-label#FormSectionRowLabel',
        },
      },
      fields: [formSection],
      required: true,
    },
  ],
};
