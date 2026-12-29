import { environmentVariables } from '@/config/environment-variables';
import { ceviGroupsField } from '@/features/payload-cms/payload-cms/chat-channels/cevi-groups-field';
import { isEmptySelection } from '@/features/payload-cms/payload-cms/chat-channels/people-selection';
import { pushSelectionOf } from '@/features/payload-cms/payload-cms/utils/announcement-push-audience';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { Announcement } from '@/features/payload-cms/payload-types';
import type { Condition, Field, RadioFieldValidation } from 'payload';
import { radio } from 'payload/shared';

const isLimited: Condition<Announcement> = (data) => data.pushAudience === 'selection';

/** A limited push needs somebody to go to: nothing picked must not read as everybody. */
const validatePushAudience: RadioFieldValidation = (value, options) => {
  const selection = pushSelectionOf({
    ...(options.siblingData as Partial<Announcement>),
    pushAudience: value === 'selection' ? 'selection' : 'all',
  });
  if (selection !== undefined && isEmptySelection(selection)) {
    return getValidationMessage(options.req.i18n.language, {
      en: 'Pick at least one Quartier, Hof or group.',
      de: 'Wähle mindestens ein Quartier, einen Hof oder eine Gruppe aus.',
      fr: 'Choisis au moins un quartier, un Hof ou un groupe.',
    });
  }
  return radio(value, options);
};

/**
 * Whom the push of an announcement goes to: everybody in its channel, or the Quartiere, Höfe and
 * Cevi.DB groups picked here. It limits the push alone, the whole channel reads the announcement.
 */
export const pushAudienceFields = (): Field[] => [
  {
    name: 'pushAudience',
    label: { en: 'Push to', de: 'Push an', fr: 'Notification push à' },
    type: 'radio',
    defaultValue: 'all',
    options: [
      {
        label: { en: 'Everyone in the channel', de: 'Alle im Kanal', fr: 'Tout le canal' },
        value: 'all',
      },
      {
        label: {
          en: 'Only Quartiers, Höfe or groups',
          de: 'Nur Quartiere, Höfe oder Gruppen',
          fr: 'Seulement des quartiers, Hofs ou groupes',
        },
        value: 'selection',
      },
    ],
    validate: validatePushAudience,
    admin: {
      // the Höfe and Quartiere are kept only where the Hof dashboard is
      condition: () => environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD,
      description: {
        en: 'Everyone in the channel can read the announcement in any case. Choose before publishing: a change afterwards sends no new push.',
        de: 'Lesen können die Ankündigung immer alle im Kanal. Vor dem Veröffentlichen wählen: Eine Änderung danach löst keinen neuen Push aus.',
        fr: "Tout le canal peut lire l'annonce dans tous les cas. À choisir avant la publication : une modification ultérieure n'envoie pas de nouvelle notification.",
      },
    },
  },
  {
    name: 'pushQuartiere',
    label: { en: 'Quartiers', de: 'Quartiere', fr: 'Quartiers' },
    type: 'relationship',
    relationTo: 'quartiere',
    hasMany: true,
    admin: { condition: isLimited, allowCreate: false, allowEdit: false },
  },
  {
    name: 'pushHoefe',
    label: { en: 'Höfe', de: 'Höfe', fr: 'Hofs' },
    type: 'relationship',
    relationTo: 'hoefe',
    hasMany: true,
    admin: {
      condition: isLimited,
      allowCreate: false,
      allowEdit: false,
      description: {
        en: 'The push reaches everyone registered at one of these Höfe or at a Hof of these Quartiers, and their AVPs.',
        de: 'Den Push bekommt, wer an einem dieser Höfe oder an einem Hof dieser Quartiere angemeldet ist, dazu die AVPs.',
        fr: "La notification atteint les personnes inscrites à l'un de ces Hofs ou à un Hof de ces quartiers, ainsi que leurs AVP.",
      },
    },
  },
  ceviGroupsField({
    name: 'pushCeviGroups',
    label: { en: 'Cevi.DB groups', de: 'Cevi.DB-Gruppen', fr: 'Groupes Cevi.DB' },
    description: {
      en: 'For people without a Hof, like a Ressort. The name of the group is shown in the app.',
      de: 'Für Personen ohne Hof, zum Beispiel ein Ressort. Der Name der Gruppe steht in der App.',
      fr: "Pour les personnes sans Hof, par exemple un Ressort. Le nom du groupe s'affiche dans l'app.",
    },
    condition: isLimited,
  }),
  {
    name: 'pushAudiencePreview',
    type: 'ui',
    admin: {
      condition: isLimited,
      components: {
        Field:
          '@/features/payload-cms/payload-cms/components/chat-channel/push-audience-preview#PushAudiencePreview',
      },
      disableListColumn: true,
    },
  },
];
