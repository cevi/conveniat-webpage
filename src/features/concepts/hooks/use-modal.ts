'use client';

import type React from 'react';
import { useEffect, useRef } from 'react';

/** Opens the dialog over the page, from where the browser keeps the focus inside of it. */
export const useModal = (): React.RefObject<HTMLDialogElement | null> => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return dialog;
};
