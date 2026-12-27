'use client';

import { scrollBehavior } from '@/features/hof-dashboard/utils/scroll-behavior';
import { useEffect, type RefObject } from 'react';

/** Whether the top of an element is in the upper half of the screen, below what sticks there. */
const topInView = (element: HTMLElement): boolean => {
  const { top } = element.getBoundingClientRect();
  const margin = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
  return top >= margin && top < globalThis.innerHeight / 2;
};

/**
 * Brings the screen of a form into view once it has rendered, from its way back on, and moves
 * the focus to the form so a keyboard or screen reader follows. Where that is in view already,
 * the page stays where it is. The form is looked up within this dashboard, since a page could
 * hold two. Then the target is forgotten, so a later render does not jump again.
 */
export const useScrollToForm = (
  container: RefObject<HTMLElement | null>,
  target: string | undefined,
  clearTarget: () => void,
): void => {
  useEffect(() => {
    if (target === undefined) return;
    // the tab shows its panel in a render of its own, so the card is visible a frame later
    const frame = requestAnimationFrame(() => {
      const card = container.current?.querySelector<HTMLElement>(
        `[data-form="${CSS.escape(target)}"]`,
      );
      const screen = card?.closest<HTMLElement>('[data-form-screen]');
      if (screen !== null && screen !== undefined && !topInView(screen)) {
        screen.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      }
      card?.focus({ preventScroll: true });
      clearTarget();
    });
    return (): void => cancelAnimationFrame(frame);
  }, [container, target, clearTarget]);
};
