'use client';
import {
  adminRightsExpiredText,
  loginAgainText,
} from '@/features/payload-cms/payload-cms/components/admin-rights-expired/admin-rights-expired-texts';
import type { Locale } from '@/types/types';
import { handleLogin } from '@/utils/login-handler';
import { loginFailedTranslation } from '@/utils/shared-translations';
import { Banner, Button } from '@payloadcms/ui';
import type React from 'react';
import { useState } from 'react';

interface AdminRightsExpiredNoticeProperties {
  locale: Locale;
  /** Where the new login returns to; without one it is the page that is open. */
  returnPath?: string | undefined;
}

/**
 * Says that the rights of the admin panel expired, with the button that starts a new login with
 * Cevi.DB, which gives them back.
 */
export const AdminRightsExpiredNotice: React.FC<AdminRightsExpiredNoticeProperties> = ({
  locale,
  returnPath,
}) => {
  const [couldNotStart, setCouldNotStart] = useState(false);

  const loginAgain = (): void => {
    setCouldNotStart(false);
    const target = returnPath ?? `${globalThis.location.pathname}${globalThis.location.search}`;
    handleLogin(target, () => setCouldNotStart(true));
  };

  return (
    <Banner className="m-0" type="error">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>{adminRightsExpiredText[locale]}</span>
        <Button buttonStyle="primary" className="m-0" size="small" onClick={loginAgain}>
          {loginAgainText[locale]}
        </Button>
      </div>
      {couldNotStart && <p className="mt-2 mb-0">{loginFailedTranslation[locale]}</p>}
    </Banner>
  );
};
