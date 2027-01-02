import type { Field } from 'payload';

/** What a person hands in with a form: their answers and the form they answered. */
const HANDED_IN_FIELDS = new Set(['form', 'submissionData']);

/**
 * Keeps a submission's answers and its form as the person handed them in. Nobody changes them
 * over the REST API or in the admin panel, whatever their role or the rights given to their
 * group: the reviewers set the approval and the review fields next to them, and a correction is
 * a new submission. Payload keeps the stored value of a field whose update access says no, and
 * shows it read-only in the admin panel. Server code writes through the local API or straight to
 * the database, which skip the check, like the number of a Besuchstag registration.
 *
 * @param fields - the default fields of the form builder's submissions
 * @returns the same fields, the handed-in ones closed to updates
 */
export const lockHandedInFields = (fields: Field[]): Field[] =>
  fields.map((field) =>
    'name' in field && field.type !== 'ui' && HANDED_IN_FIELDS.has(field.name)
      ? ({ ...field, access: { ...field.access, update: (): boolean => false } } as Field)
      : field,
  );
