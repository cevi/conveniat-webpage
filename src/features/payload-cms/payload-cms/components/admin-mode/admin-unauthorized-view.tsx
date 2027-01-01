import { environmentVariables } from '@/config/environment-variables';
import { holdsAdminModeRole } from '@/features/payload-cms/payload-cms/access-rules/admin-mode-groups';
import { AdminModeStartButton } from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-start-button';
import {
  adminModeExplanation,
  adminModeNeededText,
  adminModeNeededTitle,
} from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import {
  resolveLoginReturnPath,
  returnsToAdminPanel,
} from '@/features/payload-cms/payload-cms/components/login-page/login-return-path';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { getCachedSession } from '@/utils/auth';
import { Button } from '@payloadcms/ui';
import type { AdminViewServerProps } from 'payload';
import { formatAdminURL } from 'payload/shared';
import type React from 'react';

/** The pages of the panel that end or start a login are no page to come back to after one. */
const LOGIN_PAGES = new Set(['/admin/login', '/admin/logout', '/admin/unauthorized']);

const isPageToReturnTo = (returnPath: string | undefined): returnPath is string =>
  returnsToAdminPanel(returnPath) &&
  !LOGIN_PAGES.has(new URL(returnPath ?? '', 'http://localhost').pathname);

/** Whether the signed-in person has a role of the admin panel and only lacks admin mode. */
const needsAdminMode = async (): Promise<boolean> => {
  const session = await getCachedSession();
  if (session === null || session.user.admin_mode_until !== undefined) return false;
  return holdsAdminModeRole(session.user.member_group_ids ?? session.user.group_ids ?? []);
};

/**
 * Payload's page for somebody signed in who may not open the admin panel. Whoever has a role of
 * it and only lacks admin mode starts it here, and returns to the page Payload turned them away
 * from, which it names in `?redirect`. Everybody else gets Payload's own words.
 */
const AdminUnauthorizedView: React.FC<AdminViewServerProps> = async ({
  initPageResult,
  searchParams,
}) => {
  const { i18n, payload, user } = initPageResult.req;
  const locale = getAdminLocale(i18n);

  if (await needsAdminMode()) {
    const redirect = searchParams?.['redirect'];
    const returnPath = resolveLoginReturnPath([Array.isArray(redirect) ? redirect[0] : redirect]);
    return (
      <div className="flex max-w-xl flex-col gap-6">
        <h1 className="m-0 text-3xl font-bold">{adminModeNeededTitle[locale]}</h1>
        <p className="m-0 text-(--theme-elevation-600)">
          {adminModeNeededText[locale]}{' '}
          {
            adminModeExplanation(
              environmentVariables.ADMIN_MODE_HOURS,
              environmentVariables.ADMIN_MODE_IDLE_MINUTES,
            )[locale]
          }
        </p>
        <AdminModeStartButton
          locale={locale}
          returnPath={isPageToReturnTo(returnPath) ? returnPath : '/admin'}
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
