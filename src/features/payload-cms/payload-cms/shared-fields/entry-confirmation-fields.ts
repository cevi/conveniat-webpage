import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import { dayKeyOf } from '@/features/schedule/utils/time-utils';
import type { CollectionBeforeChangeHook, Field } from 'payload';

/** What a confirmation covers: whoever changes any of it opens the question again. */
export interface ConfirmedValues {
  /** `YYYY-MM-DD` */
  date: string;
  time: string;
  /** id of the place on the camp map */
  location: string;
  /** ids of the Quartiere, sorted; empty for the whole camp */
  quartiere: string[];
}

/** A block as Payload hands it to a hook, or a form holds it: any part can be missing. */
interface BlockParts {
  timeslot?: Partial<CampScheduleEntry['timeslot']> | undefined;
  location?: CampScheduleEntry['location'] | null | undefined;
  quartiere?: CampScheduleEntry['quartiere'] | undefined;
}

const idOf = (value: string | { id: string } | null | undefined): string =>
  typeof value === 'string' ? value : (value?.id ?? '');

/** Reads what a confirmation covers off a block, as it is stored or as a form holds it. */
export const confirmableValuesOf = ({
  timeslot,
  location,
  quartiere,
}: BlockParts): ConfirmedValues => ({
  // the day alone: the date picker adds an hour that means nothing
  date: dayKeyOf(timeslot?.date ?? ''),
  time: timeslot?.time ?? '',
  location: idOf(location),
  quartiere: (quartiere ?? []).map((quartier) => idOf(quartier)).toSorted(),
});

/** Which of the covered values differ between two states of a block. */
export const changedValues = (
  before: ConfirmedValues,
  after: ConfirmedValues,
): (keyof ConfirmedValues)[] =>
  (['date', 'time', 'location', 'quartiere'] as const).filter(
    (key) => String(before[key]) !== String(after[key]),
  );

/**
 * Set on a request that confirms the blocks it updates (`true`), or takes the confirmation back
 * (`false`). Only the endpoint behind "Bestätigen" sets it.
 */
export const ENTRY_CONFIRMATION_CONTEXT = 'entryConfirmation';

const UNCONFIRMED = {
  confirmationStatus: 'provisional',
  confirmedAt: null,
  confirmedBy: null,
  confirmedValues: null,
} as const;

/**
 * Works out on every save whether a block is still what somebody confirmed. Nobody has to
 * remember to set it back: a block whose date, time, place or Quartiere differ from the confirmed
 * ones is provisional, and one that returns to them is confirmed again. A new block, an imported
 * one and a copy start provisional.
 */
export const keepEntryConfirmation: CollectionBeforeChangeHook<CampScheduleEntry> = ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  const decision = req.context[ENTRY_CONFIRMATION_CONTEXT];
  if (operation === 'create' || decision === false) return { ...data, ...UNCONFIRMED };

  const merged = { ...originalDoc, ...data };
  const values = confirmableValuesOf(merged);
  if (decision === true) {
    return {
      ...data,
      confirmationStatus: 'confirmed',
      confirmedAt: new Date().toISOString(),
      confirmedBy: req.user?.id ?? null,
      confirmedValues: values,
    };
  }

  const confirmed = merged.confirmedValues as ConfirmedValues | null | undefined;
  const isConfirmed =
    confirmed !== null && confirmed !== undefined && changedValues(confirmed, values).length === 0;
  return { ...data, confirmationStatus: isConfirmed ? 'confirmed' : 'provisional' };
};

const UI = '@/features/payload-cms/payload-cms/components/entry-confirmation/entry-confirmation';

/** Closed to every form and API: {@link keepEntryConfirmation} writes them. */
const access = { create: (): boolean => false, update: (): boolean => false };

/** Whether the time and place of a block are fixed or can still change. */
export const confirmationStatusField: Field = {
  name: 'confirmationStatus',
  label: { de: 'Stand', en: 'Status', fr: 'État' },
  type: 'select',
  options: [
    { value: 'provisional', label: { de: 'provisorisch', en: 'provisional', fr: 'provisoire' } },
    { value: 'confirmed', label: { de: 'bestätigt', en: 'confirmed', fr: 'confirmé' } },
  ],
  access,
  admin: {
    components: { Field: `${UI}#ConfirmationNotice`, Cell: `${UI}#ConfirmationCell` },
  },
};

/** The last confirmation of a block: when, by whom, and of which values. */
export const lastConfirmationFields: Field[] = [
  {
    name: 'confirmedAt',
    label: { de: 'Zuletzt bestätigt am', en: 'Last confirmed on', fr: 'Dernière confirmation le' },
    type: 'date',
    access,
    admin: {
      readOnly: true,
      position: 'sidebar',
      date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd.MM.yyyy, HH:mm' },
    },
  },
  {
    name: 'confirmedBy',
    label: {
      de: 'Zuletzt bestätigt von',
      en: 'Last confirmed by',
      fr: 'Dernière confirmation par',
    },
    type: 'relationship',
    relationTo: 'users',
    access,
    admin: { readOnly: true, position: 'sidebar' },
  },
  {
    name: 'confirmedValues',
    type: 'json',
    // only the comparison needs them, no reader does
    hidden: true,
    access,
  },
];
