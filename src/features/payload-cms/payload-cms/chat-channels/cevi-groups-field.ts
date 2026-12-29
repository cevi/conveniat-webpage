import type { ArrayField, Condition } from 'payload';

/** What differs between the lists of Cevi.DB groups an editor fills in. */
interface CeviGroupsFieldOptions {
  name: string;
  label: Record<string, string>;
  description: Record<string, string>;
  condition: Condition;
}

/**
 * A list of Cevi.DB groups, each picked by its name or typed in by its ID. The collection has to
 * serve `/group-suggestions`, see `channelEndpoints`.
 */
export const ceviGroupsField = ({
  name,
  label,
  description,
  condition,
}: CeviGroupsFieldOptions): ArrayField => ({
  name,
  label,
  labels: {
    singular: { en: 'Cevi.DB group', de: 'Cevi.DB-Gruppe', fr: 'Groupe Cevi.DB' },
    plural: { en: 'Cevi.DB groups', de: 'Cevi.DB-Gruppen', fr: 'Groupes Cevi.DB' },
  },
  type: 'array',
  admin: {
    condition,
    description,
    components: {
      RowLabel:
        '@/features/payload-cms/payload-cms/components/chat-channel/cevi-group-row-label#CeviGroupRowLabel',
    },
  },
  fields: [
    {
      name: 'groupId',
      label: { en: 'Cevi.DB group', de: 'Cevi.DB-Gruppe', fr: 'Groupe Cevi.DB' },
      type: 'number',
      required: true,
      admin: {
        components: {
          Field:
            '@/features/payload-cms/payload-cms/components/chat-channel/cevi-group-picker#CeviGroupPicker',
        },
      },
    },
    {
      // filled in by the picker; only shown so a group typed in by its ID can be named
      name: 'groupName',
      label: { en: 'Group Name', de: 'Gruppenname', fr: 'Nom du groupe' },
      type: 'text',
    },
  ],
});
