'use client';

import type React from 'react';
import { useEffect, useRef } from 'react';

/** What the button of Payload's Popup leaves out for the keyboard and for screen readers. */
export const usePopupButton = (
  isOpen: boolean,
): {
  labelReference: React.RefObject<HTMLButtonElement | HTMLAnchorElement | null>;
  focusButton: () => void;
} => {
  const labelReference = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  useEffect(() => {
    labelReference.current?.closest('button')?.setAttribute('aria-expanded', String(isOpen));
  }, [isOpen]);
  return {
    labelReference,
    focusButton: () => labelReference.current?.closest('button')?.focus(),
  };
};
