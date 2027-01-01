'use client';

import {
  couldNotEndAdminModeText,
  endAdminModeText,
  loggedInAsAdminText,
  showAdminSessionsText,
} from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import { usePopupButton } from '@/features/payload-cms/payload-cms/hooks/use-popup-button';
import type { Locale } from '@/types/types';
import { endAdminMode } from '@/utils/login-handler';
import { Popup, PopupList, toast } from '@payloadcms/ui';
import { ShieldCheck } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

/**
 * Ends admin mode and opens the admin panel again, which then offers to start it. The login of
 * the app stays.
 */
const useEndAdminMode = (locale: Locale): { isEnding: boolean; end: () => void } => {
  const [isEnding, setIsEnding] = useState(false);

  const end = (): void => {
    setIsEnding(true);
    endAdminMode()
      .catch(() => false)
      .then((hasEnded) => {
        if (hasEnded) {
          // a full load: the panel keeps the person and their permissions in its client state
          globalThis.location.assign('/admin');
          return;
        }
        setIsEnding(false);
        toast.error(couldNotEndAdminModeText[locale]);
      })
      .catch(() => setIsEnding(false));
  };
  return { isEnding, end };
};

/** The button of `AdminModeAction` and its menu. A phone has room for the icon and "Admin". */
export const AdminModeMenu: React.FC<{
  locale: Locale;
  endsText: string;
  sessionsUrl: string;
}> = ({ locale, endsText, sessionsUrl }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { labelReference, focusButton } = usePopupButton(isOpen);
  const { isEnding, end } = useEndAdminMode(locale);

  return (
    <Popup
      caret={false}
      size="large"
      horizontalAlign="right"
      onToggleOpen={setIsOpen}
      onToggleClose={() => setIsOpen(false)}
      button={
        <span
          ref={labelReference}
          className="flex h-7 items-center gap-1.5 rounded-(--style-radius-s) bg-(--theme-elevation-800) px-2.5 text-(--theme-elevation-0)"
        >
          <ShieldCheck className="size-4 shrink-0" aria-hidden />
          <span className="max-md:sr-only">{loggedInAsAdminText[locale]}</span>
          <span className="md:hidden" aria-hidden>
            Admin
          </span>
        </span>
      }
      render={({ close }) => (
        <>
          <p className="m-0 max-w-80 px-2.5 pt-1 pb-3 whitespace-normal text-(--theme-elevation-600)">
            {endsText}
          </p>
          <PopupList.ButtonGroup>
            <PopupList.Button href={sessionsUrl} onClick={close}>
              {showAdminSessionsText[locale]}
            </PopupList.Button>
            <PopupList.Button
              disabled={isEnding}
              onClick={() => {
                close();
                // the entry disappears with the menu, and the focus with it
                focusButton();
                end();
              }}
            >
              {endAdminModeText[locale]}
            </PopupList.Button>
          </PopupList.ButtonGroup>
        </>
      )}
    />
  );
};
