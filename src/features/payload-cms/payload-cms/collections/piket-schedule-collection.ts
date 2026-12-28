import {
  EMERGENCY_HANDLER_ROLES,
  FORUM_ZENTRALE_ROLES,
  getPlannedPiketKinds,
  hiddenUnlessRole,
  type PiketKind,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { LastEditedByUserField } from '@/features/payload-cms/payload-cms/shared-fields/last-edited-by-user-field';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { Access, CollectionConfig, DateFieldValidation, FieldAccess } from 'payload';

const EndAfterStartTimeValidation: DateFieldValidation = (value, { siblingData, req }) => {
  const localeString = req.i18n.language;
  const startTimeRaw = (siblingData as { startTime?: string }).startTime;
  if (startTimeRaw === undefined || startTimeRaw === '') {
    return getValidationMessage(localeString, {
      en: 'Start time is required.',
      de: 'Startzeit ist erforderlich.',
      fr: 'L’heure de début est requise.',
    });
  }
  const startTime = new Date(startTimeRaw);
  const endTime = new Date(value as unknown as string);
  if (endTime <= startTime) {
    return getValidationMessage(localeString, {
      en: 'End time must be later than start time.',
      de: 'Endzeit muss nach der Startzeit liegen.',
      fr: 'L’heure de fin doit être postérieure à l’heure de début.',
    });
  }
  return true;
};

const canPlanPiket: Access = ({ req }) => getPlannedPiketKinds(req.user).length > 0;

/**
 * Whoever plans one kind of piket changes the entries for that kind alone. An entry for both
 * kinds is left to the full admins, because a change to it moves the other team's piket as well.
 */
const canChangePiket: Access = ({ req }) => {
  const kinds = getPlannedPiketKinds(req.user);
  if (kinds.length !== 1) return kinds.length > 0;
  return {
    and: [
      { chatTypes: { in: kinds } },
      { chatTypes: { not_in: kinds.includes('FORUM') ? ['EMERGENCY'] : ['FORUM'] } },
    ],
  };
};

/** Whoever runs the forum reads every entry, whoever handles the alerts those for emergencies. */
const canReadPiket: Access = ({ req }) => {
  const kinds = getPlannedPiketKinds(req.user);
  if (kinds.includes('FORUM')) return true;
  return kinds.length > 0 && { chatTypes: { in: kinds } };
};

/** Whoever plans one kind of piket does not pick it, see the `defaultValue` of the field. */
const canPickPiketKind: FieldAccess = ({ req }) => getPlannedPiketKinds(req.user).length !== 1;

export const PiketScheduleCollection: CollectionConfig = {
  slug: 'piket-schedules',
  trash: true,
  labels: {
    singular: {
      en: 'Piket duty',
      de: 'Piket-Dienst',
      fr: 'Service de piquet',
    },
    plural: {
      en: 'Piket duties',
      de: 'Piket-Dienste',
      fr: 'Services de piquet',
    },
  },
  admin: {
    useAsTitle: 'id',
    group: AdminPanelDashboardGroups.AppOperations.label,
    hidden: hiddenUnlessRole([...EMERGENCY_HANDLER_ROLES, ...FORUM_ZENTRALE_ROLES]),
    defaultColumns: ['startTime', 'endTime', 'chatTypes', 'users'],
    description: {
      de: 'Wer wann Piket hat. Das Notfall-Piket plant die Notfallzentrale, das Forum-Piket das LVZ.',
      en: 'Who is on piket duty when. The Notfallzentrale plans the emergency piket, the LVZ the forum piket.',
      fr: 'Qui est de piquet et quand. La Notfallzentrale planifie le piquet d’urgence, le LVZ celui du forum.',
    },
  },
  access: {
    read: canReadPiket,
    create: canPlanPiket,
    update: canChangePiket,
    delete: canChangePiket,
  },
  hooks: {
    afterChange: [
      async ({ req }): Promise<void> => {
        try {
          const { syncPiketMembersToOpenChats } =
            await import('@/features/chat/api/utils/piket-service');
          await syncPiketMembersToOpenChats(req.payload);
        } catch (error: unknown) {
          req.payload.logger.error({
            err: error instanceof Error ? error : new Error(String(error)),
            msg: 'Failed to run piket schedule afterChange membership sync',
          });
        }
      },
    ],
  },
  fields: [
    {
      name: 'users',
      label: { de: 'Im Piket', en: 'On duty', fr: 'De piquet' },
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      required: true,
    },
    {
      name: 'startTime',
      label: { de: 'Beginn', en: 'Start', fr: 'Début' },
      type: 'date',
      required: true,
      admin: {
        date: {
          pickerAppearance: 'dayAndTime',
        },
      },
    },
    {
      name: 'endTime',
      label: { de: 'Ende', en: 'End', fr: 'Fin' },
      type: 'date',
      required: true,
      validate: EndAfterStartTimeValidation,
      admin: {
        date: {
          pickerAppearance: 'dayAndTime',
        },
      },
    },
    {
      name: 'chatTypes',
      label: { de: 'Zuständig für', en: 'Responsible for', fr: 'Responsable de' },
      type: 'select',
      hasMany: true,
      required: true,
      options: [
        { label: { de: 'Notfall', en: 'Emergency', fr: 'Urgence' }, value: 'EMERGENCY' },
        // on duty for the forum: a push for every post and comment, and the right to change
        // the status of posts and hand them to helpers, see `resolveForumModerator`
        { label: { de: 'Forum', en: 'Forum', fr: 'Forum' }, value: 'FORUM' },
      ],
      access: { create: canPickPiketKind, update: canPickPiketKind },
      // Payload falls back to it for whoever may not pick the kind
      defaultValue: ({ user }): PiketKind[] | undefined => {
        const kinds = getPlannedPiketKinds(user);
        return kinds.length === 1 ? kinds : undefined;
      },
    },
    LastEditedByUserField,
  ],
};
