import { DEFAULT_EMAIL_SUBJECT } from '@/features/payload-cms/payload-cms/plugins/form/default-email-subject';
import { formEmailEditor } from '@/features/payload-cms/payload-cms/plugins/form/tabs/form-email-editor';
import { validateEmailFrom } from '@/features/payload-cms/payload-cms/plugins/form/validate-email-from';
import { notOverMcp } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-hides-people';
import { patchRichTextLinkHook } from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import type { Field, Tab } from 'payload';

const formSubmitButtonLabelField: Field = {
  name: 'submitButtonLabel',
  type: 'text',
  required: true,
  localized: true,
};

const formConfirmationTypeField: Field = {
  name: 'confirmationType',
  type: 'radio',
  admin: {
    description:
      'Choose whether to display an on-page message or redirect to a different page after they submit the form.',
    layout: 'horizontal',
  },
  defaultValue: 'message',
  options: [
    { label: 'Message', value: 'message' },
    { label: 'Redirect', value: 'redirect' },
  ],
};

const formRedirectField: Field = {
  name: 'redirect',
  type: 'group',
  admin: {
    condition: (_, siblingData) => siblingData['confirmationType'] === 'redirect',
    hideGutter: true,
  },
  fields: [
    {
      name: 'url',
      type: 'text',
      label: 'URL to redirect to',
      required: true,
      // the address decides the language, so each language links its own page
      localized: true,
      admin: {
        description: {
          en: 'The page in the language you are editing, e.g. /fr/merci for French. An address without a language prefix is German.',
          de: 'Die Seite in der Sprache, die Sie gerade bearbeiten, z. B. /fr/merci für Französisch. Eine Adresse ohne Sprachpräfix ist deutsch.',
          fr: 'La page dans la langue que vous modifiez, p. ex. /fr/merci pour le français. Une adresse sans préfixe de langue est en allemand.',
        },
      },
    },
  ],
};

const formEmailField: Field = {
  name: 'emails',
  type: 'array',
  // a client cannot see the recipients, so sending the list back would lose them
  access: { update: notOverMcp },
  admin: {
    description: {
      en: "Send custom emails when the form submits. Use comma separated lists to send the same email to multiple recipients. To reference a value from this form, wrap that field's name with double curly brackets, i.e. {{firstName}}. You can use a wildcard {{*}} to output all data, {{*:table}} to format it as an HTML table in the email, and {{approval-link}} (or {{approval-link :: Link Text}}) to insert an approval link for the submission. {{signatur}} (or {{signatur :: Ressort Programm}}) ends the email with the official signature.",
      de: 'Senden Sie benutzerdefinierte E-Mails, wenn das Formular übermittelt wird. Verwenden Sie durch Kommas getrennte Listen, um dieselbe E-Mail an mehrere Empfänger zu senden. Um auf einen Wert aus diesem Formular zu verweisen, schließen Sie den Namen dieses Felds in doppelte geschweifte Klammern ein, z. B. {{firstName}}. Sie können einen Platzhalter {{*}} verwenden, um alle Daten auszugeben, {{*:table}}, um sie als HTML-Tabelle in der E-Mail zu formatieren, und {{approval-link}} (oder {{approval-link :: Link Text}}), um einen Freigabelink einzufügen. {{signatur}} (oder {{signatur :: Ressort Programm}}) beendet die E-Mail mit der offiziellen Signatur.',
      fr: "Envoyez des e-mails personnalisés lorsque le formulaire est soumis. Utilisez des listes séparées par des virgules pour envoyer le même e-mail à plusieurs destinataires. Pour faire référence à une valeur de ce formulaire, entourez le nom de ce champ de doubles accolades, par exemple {{firstName}}. Vous pouvez utiliser un joker {{*}} pour afficher toutes les données, {{*:table}} pour les formater sous forme de tableau HTML dans l'e-mail, et {{approval-link}} (ou {{approval-link :: Texte du lien}}) pour insérer un lien d'approbation. {{signatur}} (ou {{signatur :: Ressort Programm}}) termine l’e-mail par la signature officielle.",
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'emailTo',
          type: 'text',
          access: { read: notOverMcp },
          admin: { placeholder: '"Email Sender" <sender@email.com>', width: '100%' },
          label: 'Email To',
        },
        {
          name: 'cc',
          type: 'text',
          access: { read: notOverMcp },
          admin: { style: { maxWidth: '50%' } },
          label: 'CC',
        },
        {
          name: 'bcc',
          type: 'text',
          access: { read: notOverMcp },
          admin: { style: { maxWidth: '50%' } },
          label: 'BCC',
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'replyTo',
          type: 'text',
          access: { read: notOverMcp },
          admin: { placeholder: '"Reply To" <reply-to@email.com>', width: '50%' },
          label: 'Reply To',
        },
        {
          name: 'emailFrom',
          type: 'text',
          access: { read: notOverMcp },
          validate: validateEmailFrom(),
          admin: {
            placeholder: '"Email From" <email-from@email.com>',
            width: '50%',
          },
          label: 'Email From',
        },
      ],
    },
    {
      name: 'sendCondition',
      type: 'group',
      label: {
        en: 'Send Condition',
        de: 'Versandbedingung',
        fr: "Condition d'envoi",
      },
      admin: {
        description: {
          en: 'Only sends this email when the named form field holds the given value. Leave the field name empty to always send it.',
          de: 'Sendet diese E-Mail nur, wenn das genannte Formularfeld den angegebenen Wert hat. Feldname leer lassen, um sie immer zu senden.',
          fr: "N'envoie cet e-mail que si le champ nommé du formulaire a la valeur indiquée. Laisser le nom du champ vide pour toujours l'envoyer.",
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
      name: 'subject',
      type: 'text',
      defaultValue: DEFAULT_EMAIL_SUBJECT,
      label: 'Subject',
      localized: true,
      required: true,
    },
    {
      name: 'attachFiles',
      type: 'checkbox',
      defaultValue: false,
      label: {
        en: 'Attach Uploaded Files',
        de: 'Hochgeladene Dateien als Anhang mitsenden',
        fr: 'Joindre les fichiers téléversés',
      },
      admin: {
        description: {
          en: 'If checked, files uploaded in this form submission will be attached to this email.',
          de: 'Wenn aktiviert, werden mit diesem Formular hochgeladene Dateien an diese E-Mail angehängt.',
          fr: 'Si cette option est cochée, les fichiers téléversés dans ce formulaire seront joints à cet e-mail.',
        },
      },
    },
    {
      name: 'message',
      type: 'richText',
      admin: { description: 'Enter the message that should be sent in this email.' },
      label: 'Message',
      localized: true,
      editor: formEmailEditor,
      hooks: patchRichTextLinkHook,
    },
  ],
};

const formConfirmationMessageField: Field = {
  name: 'confirmationMessage',
  type: 'richText',
  admin: {
    condition: (_, siblingData) => siblingData['confirmationType'] === 'message',
  },
  localized: true,
  required: true,
  editor: formEmailEditor,
  hooks: patchRichTextLinkHook,
};

export const confirmationSettingsTab: Tab = {
  label: {
    en: 'Confirmation Settings',
    de: 'Bestätigungs-Einstellungen',
    fr: 'Paramètres de confirmation',
  },
  fields: [
    formSubmitButtonLabelField,
    formConfirmationTypeField,
    formConfirmationMessageField,
    formRedirectField,
    formEmailField,
  ],
};
