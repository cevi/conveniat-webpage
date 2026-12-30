import { sessionHoldsExpiredAdminRights } from '@/features/payload-cms/payload-cms/components/admin-rights-expired/admin-rights-expired-header';
import { AdminRightsExpiredNotice } from '@/features/payload-cms/payload-cms/components/admin-rights-expired/admin-rights-expired-notice';
import { adminRightsExpiredTitle } from '@/features/payload-cms/payload-cms/components/admin-rights-expired/admin-rights-expired-texts';
import {
  resolveLoginReturnPath,
  returnsToAdminPanel,
} from '@/features/payload-cms/payload-cms/components/login-page/login-return-path';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { Button } from '@payloadcms/ui';
import type { AdminViewServerProps } from 'payload';
import { formatAdminURL } from 'payload/shared';
import type React from 'react';

/**
 * Payload's page for somebody signed in who may not open the admin panel. Whose admin rights
 * expired reads that and logs in again, and returns to the page Payload turned them away from,
 * which it names in `?redirect`. Everybody else gets Payload's own words.
 */
const AdminUnauthorizedView: React.FC<AdminViewServerProps> = async ({
  initPageResult,
  searchParams,
}) => {
  const { i18n, payload, user } = initPageResult.req;
  const locale = getAdminLocale(i18n);

  if (await sessionHoldsExpiredAdminRights()) {
    const redirect = searchParams?.['redirect'];
    const returnPath = resolveLoginReturnPath([Array.isArray(redirect) ? redirect[0] : redirect]);
    return (
      <div className="flex flex-col gap-6">
        <h1 className="m-0 text-3xl font-bold">{adminRightsExpiredTitle[locale]}</h1>
        <AdminRightsExpiredNotice
          locale={locale}
          returnPath={returnsToAdminPanel(returnPath) ? returnPath : '/admin'}
        />
      </div>
    );
  }

  const {
    admin: { routes },
    routes: { admin: adminRoute },
  } = payload.config;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-3xl font-bold">
        {i18n.t(
          user !== null && initPageResult.permissions.canAccessAdmin !== true
            ? 'error:unauthorizedAdmin'
            : 'error:unauthorized',
        )}
      </h1>
      <p className="m-0 text-(--theme-elevation-600)">{i18n.t('error:notAllowedToAccessPage')}</p>
      <div>
        <Button
          el="link"
          size="large"
          className="m-0"
          to={formatAdminURL({ adminRoute, path: routes.logout })}
        >
          {i18n.t('authentication:logOut')}
        </Button>
      </div>
    </div>
  );
};

export default AdminUnauthorizedView;
