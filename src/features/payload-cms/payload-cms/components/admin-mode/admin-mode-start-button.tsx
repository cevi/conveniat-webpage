'use client';
import { startAdminModeText } from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import type { Locale } from '@/types/types';
import { handleLogin } from '@/utils/login-handler';
import { loginFailedTranslation } from '@/utils/shared-translations';
import { Banner, Button } from '@payloadcms/ui';
import type React from 'react';
import { useState } from 'react';

interface AdminModeStartButtonProperties {
  locale: Locale;
  /** Where the login returns to. */
  returnPath: string;
}

/** Starts admin mode with a new Cevi.DB login, for somebody already logged in to the app. */
export const AdminModeStartButton: React.FC<AdminModeStartButtonProperties> = ({
  locale,
  returnPath,
}) => {
  const [couldNotStart, setCouldNotStart] = useState(false);

  const start = (): void => {
    setCouldNotStart(false);
    handleLogin(returnPath, () => setCouldNotStart(true), { adminMode: true });
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button buttonStyle="primary" className="m-0" size="large" onClick={start}>
          {startAdminModeText[locale]}
        </Button>
      </div>
      {couldNotStart && (
        <Banner className="m-0" type="error">
          {loginFailedTranslation[locale]}
        </Banner>
      )}
    </div>
  );
};
