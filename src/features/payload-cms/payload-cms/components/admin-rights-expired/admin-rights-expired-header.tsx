import { holdsExpiredAdminRights } from '@/features/payload-cms/payload-cms/access-rules/admin-rights-lifetime';
import { AdminRightsExpiredNotice } from '@/features/payload-cms/payload-cms/components/admin-rights-expired/admin-rights-expired-notice';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { getCachedSession } from '@/utils/auth';
import type { ServerProps } from 'payload';
import type React from 'react';

/**
 * Whether the signed-in person lost rights of the admin panel that a new login gives back. Asks
 * the session, whose groups are the ones Cevi.DB gave, not the ones the request acts with.
 */
export const sessionHoldsExpiredAdminRights = async (): Promise<boolean> => {
  const session = await getCachedSession();
  if (!session) return false;
  return holdsExpiredAdminRights(
    session.user.group_ids ?? [],
    session.user.signed_in_at,
    Math.floor(Date.now() / 1000),
  );
};

/**
 * Above every page of the admin panel: the notice that the admin rights expired, for whoever
 * still opens the panel with a role that does not expire.
 */
const AdminRightsExpiredHeader: React.FC<ServerProps> = async ({ i18n }) => {
  if (!(await sessionHoldsExpiredAdminRights())) return <></>;
  return (
    <div className="px-(--gutter-h) pt-4">
      <AdminRightsExpiredNotice locale={getAdminLocale(i18n)} />
    </div>
  );
};

export default AdminRightsExpiredHeader;
