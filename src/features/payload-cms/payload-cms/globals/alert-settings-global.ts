import {
  canEditEmergencyInfo,
  EMERGENCY_INFO_ROLES,
  hiddenUnlessRole,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { AlertSettingsNextKeyField } from '@/features/payload-cms/payload-cms/shared-fields/alert-settings-key-field';
import { flushPageCacheOnChangeGlobal } from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { GlobalConfig, TextFieldSingleValidation } from 'payload';

export const AlertSettingsGlobal: GlobalConfig = {
  slug: 'alert_settings',
  label: { en: 'Alert Settings', de: 'Alert Einstellungen', fr: 'Paramètres Alert' },
  access: {
    read: () => true,
    update: canEditEmergencyInfo,
  },
  admin: {
    group: AdminPanelDashboardGroups.AppOperations.label,
    hidden: hiddenUnlessRole(EMERGENCY_INFO_ROLES),
  },
  hooks: {
    afterChange: [flushPageCacheOnChangeGlobal],
  },
  fields: [
    {
      name: 'questions',
      type: 'array',
      labels: {
        singular: { en: 'Question', de: 'Frage', fr: 'Question' },
        plural: { en: 'Questions', de: 'Fragen', fr: 'Questions' },
      },
      fields: [
        {
          name: 'key',
          type: 'text',
          localized: false,
          required: false,
          label: { en: 'Question key', de: 'Frage Schlüssel', fr: 'Clé de question' },
          admin: {
            description: {
              en: 'Optional key to link from another question.',
              de: 'Optionaler Schlüssel, um von einer anderen Frage zu verlinken.',
              fr: 'Clé optionnelle pour faire le lien depuis une autre question.',
            },
          },
          validate: ((
            value: string | string[] | null | undefined,
            options: Parameters<TextFieldSingleValidation>[1],
          ): true | string => {
            const { data, req } = options;
            const localeString = req.i18n.language;
            if (value === null || value === undefined || value === '') {
              return true; // not required, so valid if empty
            }
            const dataTyped = data as { questions?: { key: string }[] };
            const allKeys = (dataTyped.questions ?? []).map((q) => q.key);
            const keyCount = allKeys.filter((k) => k === value).length;
            if (keyCount > 1) {
              return getValidationMessage(localeString, {
                en: 'Question keys must be unique',
                de: 'Frageschlüssel müssen eindeutig sein',
                fr: 'Les clés de question doivent être uniques',
              });
            }
            return true;
          }) as TextFieldSingleValidation,
        },
        {
          name: 'question',
          type: 'text',
          localized: true,
          required: true,
          label: { en: 'Question text', de: 'Fragetext', fr: 'Texte de la question' },
        },
        {
          name: 'options',
          type: 'array',
          required: true,
          minRows: 2,
          maxRows: 5,
          labels: {
            singular: { en: 'Option', de: 'Option', fr: 'Option' },
            plural: { en: 'Options', de: 'Optionen', fr: 'Options' },
          },
          fields: [
            {
              name: 'option',
              type: 'text',
              localized: true,
              required: true,
            },
            AlertSettingsNextKeyField,
          ],
        },
      ],
    },
    {
      name: 'finalResponseMessage',
      type: 'textarea',
      localized: true,
      required: true,
      label: {
        en: 'Final Response Message',
        de: 'Abschliessende Antwortnachricht',
        fr: 'Message de réponse final',
      },
    },
    {
      name: 'emergencyPhoneNumber',
      type: 'text',
      localized: true,
      required: true,
      label: {
        en: 'Emergency Phone Number',
        de: 'Notfall-Telefonnummer',
        fr: "Numéro de téléphone d'urgence",
      },
    },
  ],
};
