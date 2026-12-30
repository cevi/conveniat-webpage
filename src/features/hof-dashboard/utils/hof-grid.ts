import type {
  HofGridState,
  HofOverviewForm,
  HofOverviewRow,
} from '@/features/hof-dashboard/api/hof-overview';
import { searchable } from '@/features/hof-dashboard/utils/searchable';

export const stateOf = (hof: HofOverviewRow, formId: string): HofGridState =>
  hof.forms[formId] ?? 'missing';

/** How many Höfe stand how with the form, without those for tests. */
export const countByState = (
  hoefe: readonly HofOverviewRow[],
  formId: string,
): Record<HofGridState, number> => {
  const counts: Record<HofGridState, number> = { accepted: 0, waiting: 0, revision: 0, missing: 0 };
  for (const hof of hoefe) {
    if (!hof.excluded) counts[stateOf(hof, formId)] += 1;
  }
  return counts;
};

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
    form.daysLeft !== undefined && countByState(hoefe, form.id).missing > 0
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
