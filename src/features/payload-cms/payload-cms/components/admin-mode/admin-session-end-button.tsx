'use client';
import {
  couldNotEndAdminSessionText,
  endAdminSessionText,
} from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import { endAdminSessionAction } from '@/features/payload-cms/payload-cms/components/admin-mode/end-admin-session-action';
import type { Locale } from '@/types/types';
import { Button, toast } from '@payloadcms/ui';
import type React from 'react';
import { useState } from 'react';

/**
 * Ends one admin session of the list. Ending the session the page runs in opens the admin panel
 * again, which then offers to start admin mode.
 */
export const AdminSessionEndButton: React.FC<{
  id: string;
  isCurrent: boolean;
  locale: Locale;
}> = ({ id, isCurrent, locale }) => {
  const [isEnding, setIsEnding] = useState(false);

  const end = (): void => {
    setIsEnding(true);
    endAdminSessionAction(id)
      .catch(() => ({ ok: false }) as const)
      .then((result) => {
        if (result.ok) {
          // a full load: the panel keeps its list and permissions in its client state
          if (isCurrent) globalThis.location.assign('/admin');
          else globalThis.location.reload();
          return;
        }
        setIsEnding(false);
        toast.error(couldNotEndAdminSessionText[locale]);
      })
      .catch(() => setIsEnding(false));
  };

  return (
    <Button buttonStyle="secondary" className="m-0" size="small" disabled={isEnding} onClick={end}>
      {endAdminSessionText[locale]}
    </Button>
  );
};
