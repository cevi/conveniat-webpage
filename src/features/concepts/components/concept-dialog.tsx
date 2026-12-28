'use client';

import type React from 'react';

/**
 * A window over the page that a button of its head opens: in the middle of a large screen, at the
 * foot of a phone. It closes with Escape and a click beside it, and its content closes it through
 * `dialog`, which comes from `useModal`.
 */
export const ConceptDialog: React.FC<{
  dialog: React.RefObject<HTMLDialogElement | null>;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ dialog, title, onClose, children }) => (
  <dialog
    ref={dialog}
    aria-label={title}
    onClose={onClose}
    onClick={(event) => {
      // the dark ground around the dialog
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}
    className="m-auto max-h-[94dvh] w-[460px] max-w-[94vw] overflow-y-auto overscroll-contain rounded-[16px] bg-white text-[15px] leading-[1.5] text-[#22322a] shadow-2xl backdrop:bg-[#1c2923]/60 max-sm:mb-0 max-sm:w-screen max-sm:max-w-none max-sm:rounded-b-none"
  >
    <div className="grid gap-[16px] p-[18px] max-sm:pb-[max(18px,env(safe-area-inset-bottom))] sm:p-[24px]">
      {children}
    </div>
  </dialog>
);

export const dialogTitleClassName = 'text-heading font-body text-[21px] leading-[1.25] font-bold';
