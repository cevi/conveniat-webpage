/** Least height of what sticks to the top of the viewport. */
const STICKY_NAV_OFFSET = 100;

/** The height of what sticks to the top: the navigation, and the bar a page may set below it. */
export const stickyOffset = (): number => {
  const bar = document.querySelector<HTMLElement>('[data-page-bar]');
  if (bar === null) return STICKY_NAV_OFFSET;
  const top = Number.parseFloat(getComputedStyle(bar).top) || 0;
  return Math.max(STICKY_NAV_OFFSET, top + bar.offsetHeight + 16);
};

/** Brings an element below what sticks to the top, unless its top is in view already. */
export const scrollBelowNavigation = (element: Element): void => {
  const { top } = element.getBoundingClientRect();
  const offset = stickyOffset();
  if (top >= offset && top < window.innerHeight - 48) return;
  window.scrollTo({ top: top + window.scrollY - offset, behavior: 'smooth' });
};

/**
 * Brings the first field with an error into view. The form library focuses it only where the
 * field is an input; an upload or a choice of buttons it cannot.
 */
export const scrollToFirstError = (
  formId: string | undefined,
  isInvalid: (name: string) => boolean,
): void => {
  if (formId === undefined || formId === '') return;
  const fields = document.querySelectorAll<HTMLElement>(`#${CSS.escape(formId)} [data-field]`);
  const first = [...fields].find(({ dataset }) => isInvalid(dataset['field'] ?? ''));
  if (first !== undefined) scrollBelowNavigation(first);
};
