import type {
  HofGridState,
  HofOverviewForm,
  HofOverviewRow,
} from '@/features/hof-dashboard/api/hof-overview';
import { searchable } from '@/features/hof-dashboard/utils/searchable';

export const stateOf = (hof: HofOverviewRow, formId: string): HofGridState =>
  hof.forms[formId] ?? 'missing';

/** The Höfe that stand so with the form, without those for tests. */
export const hoefeIn = (
  hoefe: readonly HofOverviewRow[],
  formId: string,
  state: HofGridState,
): HofOverviewRow[] => hoefe.filter((hof) => !hof.excluded && stateOf(hof, formId) === state);

/** The Höfe that have not handed the form in, without those for tests. */
export const missingHoefe = (hoefe: readonly HofOverviewRow[], formId: string): HofOverviewRow[] =>
  hoefeIn(hoefe, formId, 'missing');

/** How many Höfe handed the form in, without those for tests. */
export const handedInCount = (hoefe: readonly HofOverviewRow[], formId: string): number =>
  hoefe.filter((hof) => !hof.excluded && stateOf(hof, formId) !== 'missing').length;

/**
 * The form the grid opens on: the one due next that a Hof still owes, else the one that was due
 * last, else the first.
 */
export const formToStartWith = (
  forms: readonly HofOverviewForm[],
  hoefe: readonly HofOverviewRow[],
): HofOverviewForm | undefined => {
  const owed = forms.flatMap((form) =>
    form.daysLeft !== undefined && missingHoefe(hoefe, form.id).length > 0
      ? [{ form, daysLeft: form.daysLeft }]
      : [],
  );
  const byDeadline = owed.toSorted((a, b) => a.daysLeft - b.daysLeft);
  return (
    byDeadline.find(({ daysLeft }) => daysLeft >= 0)?.form ?? byDeadline.at(-1)?.form ?? forms[0]
  );
};

const STATE_ORDER: Record<HofGridState, number> = {
  missing: 0,
  revision: 1,
  waiting: 2,
  accepted: 3,
};

/**
 * The Höfe the search finds: by where they stand with the chosen form, those who owe it first,
 * then by name, and those for tests last.
 */
export const gridRows = (
  hoefe: readonly HofOverviewRow[],
  formId: string | undefined,
  search: string,
): HofOverviewRow[] => {
  const needle = searchable(search.trim());
  return hoefe
    .filter((hof) => searchable(hof.name).includes(needle))
    .toSorted(
      (a, b) =>
        Number(a.excluded) - Number(b.excluded) ||
        (formId === undefined
          ? 0
          : STATE_ORDER[stateOf(a, formId)] - STATE_ORDER[stateOf(b, formId)]) ||
        a.name.localeCompare(b.name, 'de'),
    );
};

/**
 * Most characters of a mail link: some mail programs cut a longer one off, and with it the last
 * addresses, without saying so.
 */
const MAX_MAIL_LINK = 1800;

/** The addresses of the Höfe, each once. */
export const addressesOf = (hoefe: readonly HofOverviewRow[]): string[] => [
  ...new Map(
    hoefe.flatMap((hof) => hof.contacts).map((email) => [email.toLowerCase(), email] as const),
  ).values(),
];

/** A mail to the addresses that shows none of them to the others, unless it got too long. */
export const mailLink = (addresses: readonly string[]): string | undefined => {
  const link = `mailto:?bcc=${addresses.map((email) => encodeURIComponent(email)).join(',')}`;
  return addresses.length === 0 || link.length > MAX_MAIL_LINK ? undefined : link;
};
