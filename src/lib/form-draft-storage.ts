/**
 * What somebody has answered in a form and not sent yet, kept in `sessionStorage`. It lives here
 * rather than beside the form because logging out has to clear it, see `flushPersonalData`.
 */
const FORM_DRAFT_KEY_PREFIX = 'conveniat:form-draft:';

/** A tab can stay open for weeks; answers about a person should not stay as long. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** The answers and the step they were given on: one record, so neither is ever there alone. */
export interface FormDraft {
  /** The section that was open. Its place among the steps depends on the answers. */
  sectionId: string | undefined;
  values: Record<string, unknown>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The draft of a form, or `undefined` without one that can be used. */
export const readFormDraft = (formId: string): FormDraft | undefined => {
  try {
    const stored: unknown = JSON.parse(
      sessionStorage.getItem(FORM_DRAFT_KEY_PREFIX + formId) ?? 'null',
    );
    if (!isRecord(stored) || !isRecord(stored['values'])) return undefined;
    const { savedAt, sectionId, values } = stored;
    if (typeof savedAt !== 'number' || Date.now() - savedAt > MAX_AGE_MS) return undefined;
    return { sectionId: typeof sectionId === 'string' ? sectionId : undefined, values };
  } catch {
    return undefined;
  }
};

/** Keeps a draft for this tab. */
export const saveFormDraft = (formId: string, draft: FormDraft): void => {
  try {
    sessionStorage.setItem(
      FORM_DRAFT_KEY_PREFIX + formId,
      JSON.stringify({ ...draft, savedAt: Date.now() }),
    );
  } catch {
    // storage blocked or full: the answers live as long as the page
  }
};

export const clearFormDraft = (formId: string): void => {
  try {
    sessionStorage.removeItem(FORM_DRAFT_KEY_PREFIX + formId);
  } catch {
    // nothing we can reach to clear
  }
};

/** Drops the drafts of every form, so the next person on a shared phone does not read them. */
export const clearAllFormDrafts = (): void => {
  try {
    const keys = Array.from({ length: sessionStorage.length }, (_, index) =>
      sessionStorage.key(index),
    ).filter((key): key is string => key?.startsWith(FORM_DRAFT_KEY_PREFIX) === true);
    for (const key of keys) sessionStorage.removeItem(key);
  } catch {
    // nothing we can reach to clear
  }
};
