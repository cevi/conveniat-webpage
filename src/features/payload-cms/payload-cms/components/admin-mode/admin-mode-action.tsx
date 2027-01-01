import { environmentVariables } from '@/config/environment-variables';
import { AdminModeMenu } from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-menu';
import { adminModeEndsText } from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { getCachedSession } from '@/utils/auth';
import type { ServerProps } from 'payload';
import type React from 'react';

/**
 * In the header of every page of the admin panel: that the person is in admin mode, with a menu
 * that says when it ends, leads to the open admin sessions and ends this one.
 */
const AdminModeAction = async ({
  i18n,
  payload,
}: ServerProps): Promise<React.ReactElement | undefined> => {
  const session = await getCachedSession();
  const until = session?.user.admin_mode_until;
  if (until === undefined) return undefined;
  const locale = getAdminLocale(i18n);
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Zurich',
  }).format(new Date(until * 1000));
  return (
    <AdminModeMenu
      locale={locale}
      endsText={adminModeEndsText(time, environmentVariables.ADMIN_MODE_IDLE_MINUTES)[locale]}
      sessionsUrl={`${payload.config.routes.admin}/admin-sessions`}
    />
  );
};

export default AdminModeAction;
