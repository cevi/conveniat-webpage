import type React from 'react';
import { useEffect, useState } from 'react';

/** Whether any part of the element is on the screen right now; false again once it scrolls away. */
export const useIsOnScreen = (reference: React.RefObject<Element | null>): boolean => {
  const [isOnScreen, setIsOnScreen] = useState(false);

  useEffect(() => {
    const element = reference.current;
    if (!element) return;

    const observer = new IntersectionObserver((entries) => {
      // a fast scroll reports several crossings at once, the last one is where it stands
      setIsOnScreen(entries.at(-1)?.isIntersecting === true);
    });
    observer.observe(element);

    return (): void => observer.disconnect();
  }, [reference]);

  return isOnScreen;
};
