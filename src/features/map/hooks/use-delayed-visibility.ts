import { useEffect, useState } from 'react';

/**
 * Turns `true` once the component has been on screen for `delayMs`. A sign of waiting that shows
 * up only then does not flicker when the wait is short.
 */
export const useDelayedVisibility = (delayMs: number): boolean => {
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), delayMs);
    return (): void => clearTimeout(timer);
  }, [delayMs]);
  return isVisible;
};
