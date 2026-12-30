'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Tells whoever waited for something whether the component is still on the screen: neither
 * removed nor on a page Next.js keeps hidden after it was left.
 */
export const useIsShown = (): (() => boolean) => {
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return (): void => {
      isShown.current = false;
    };
  }, []);
  return useCallback(() => isShown.current, []);
};
