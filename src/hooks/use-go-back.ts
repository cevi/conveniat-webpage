'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/**
 * The way out of a page that is a step inside another one: back to where it started.
 *
 * @param fallbackHref where back leads when the page was opened straight from a link or a push
 */
export const useGoBack = (fallbackHref: string): (() => void) => {
  const router = useRouter();
  // opened straight from a link or a push, there is nothing in the app to go back to
  const [isEntryPage] = useState(
    () =>
      typeof location !== 'undefined' &&
      // missing in older WebViews
      typeof performance.getEntriesByType === 'function' &&
      performance.getEntriesByType('navigation')[0]?.name === location.href,
  );
  return (): void => {
    if (isEntryPage) {
      router.replace(fallbackHref);
      return;
    }
    router.back();
  };
};
