import { environmentVariables } from '@/config/environment-variables';
import { USER_BLOCKED_ERROR } from '@/features/next-auth/user-blocks/user-blocks';
import { CeviDatabaseLoginPanel } from '@/features/payload-cms/payload-cms/components/login-page/cevi-db-login-panel';
import {
  resolveLoginReturnPath,
  returnsToAdminPanel,
} from '@/features/payload-cms/payload-cms/components/login-page/login-return-path';
import type React from 'react';

const firstValue = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

interface AdminPanelLoginPageProperties {
  searchParams?: Record<string, string | string[] | undefined>;
}

/**
 * The login button on Payload's login view, which starts admin mode with the login. A login from
 * the admin panel that failed comes back here through `/login`, which names the error in `?error`
 * and in `?callbackUrl` the page of the panel the next attempt returns to.
 */
const AdminPanelLoginPage: React.FC<AdminPanelLoginPageProperties> = ({ searchParams }) => {
  const error = firstValue(searchParams?.['error']);
  const returnPath = resolveLoginReturnPath([firstValue(searchParams?.['callbackUrl'])]);

  return (
    <CeviDatabaseLoginPanel
      returnPath={returnsToAdminPanel(returnPath) ? returnPath : undefined}
      isBlocked={error === USER_BLOCKED_ERROR}
      supportEmail={environmentVariables.APP_SUPPORT_EMAIL}
      hasFailed={error !== undefined && error !== ''}
      adminModeHours={environmentVariables.ADMIN_MODE_HOURS}
      adminModeIdleMinutes={environmentVariables.ADMIN_MODE_IDLE_MINUTES}
    />
  );
};

export default AdminPanelLoginPage;
