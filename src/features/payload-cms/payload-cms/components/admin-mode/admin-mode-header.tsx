import { AdminModeEndButton } from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-end-button';
import {
  adminModeUntilText,
  showAdminSessionsText,
} from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { getCachedSession } from '@/utils/auth';
import { Pill } from '@payloadcms/ui';
import Link from 'next/link';
import type { ServerProps } from 'payload';
import type React from 'react';

/**
 * Above every page of the admin panel: until when admin mode lasts at the latest, the list of the
 * open admin sessions, and the button that ends this one.
 */
const AdminModeHeader: React.FC<ServerProps> = async ({ i18n, payload }) => {
  const session = await getCachedSession();
  const until = session?.user.admin_mode_until;
  if (until === undefined) return <></>;
  const locale = getAdminLocale(i18n);
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Zurich',
  }).format(new Date(until * 1000));
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 px-(--gutter-h) pt-3">
      <Pill pillStyle="light">{adminModeUntilText(time)[locale]}</Pill>
      <Link
        href={`${payload.config.routes.admin}/admin-sessions`}
        className="text-sm underline underline-offset-2"
      >
        {showAdminSessionsText[locale]}
      </Link>
      <AdminModeEndButton locale={locale} />
    </div>
  );
};

export default AdminModeHeader;
