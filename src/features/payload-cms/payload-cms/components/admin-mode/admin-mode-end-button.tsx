'use client';
import {
  couldNotEndAdminModeText,
  endAdminModeText,
} from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import type { Locale } from '@/types/types';
import { endAdminMode } from '@/utils/login-handler';
import { Button, toast } from '@payloadcms/ui';
import type React from 'react';
import { useState } from 'react';

/**
 * Ends admin mode and opens the admin panel again, which then offers to start it. The login of
 * the app stays.
 */
export const AdminModeEndButton: React.FC<{ locale: Locale }> = ({ locale }) => {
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

  return (
    <Button buttonStyle="pill" className="m-0" size="small" disabled={isEnding} onClick={end}>
      {endAdminModeText[locale]}
    </Button>
  );
};
