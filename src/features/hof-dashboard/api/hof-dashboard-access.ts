import { environmentVariables } from '@/config/environment-variables';
import {
  isHofDashboardReviewer,
  listAccessibleHoefe,
  listAdministeredHoefe,
} from '@/features/payload-cms/payload-cms/access-rules/accessible-hoefe';
import type { HofName } from '@/features/payload-cms/payload-cms/access-rules/can-access-hof-dashboard';
import {
  getManagedRegions,
  HOF_DASHBOARD_REVIEWER_ROLES,
  lacksOnlyAdminMode,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { middleware, trpcBaseProcedure } from '@/trpc/init';
import config from '@payload-config';
import { TRPCError } from '@trpc/server';
import { getPayload } from 'payload';

const hofDashboardEnabled = middleware(({ next }) => {
  if (!environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD) {
    throw new TRPCError({ code: 'NOT_FOUND' });
  }
  return next();
});

const assertOneOf = (hoefe: HofName[], hofId: string): HofName => {
  const hof = hoefe.find((candidate) => candidate.id === hofId);
  if (hof === undefined) throw new TRPCError({ code: 'FORBIDDEN' });
  return hof;
};

/**
 * Every signed-in user. `ctx.accessibleHoefe()` lists the Höfe they may open;
 * `ctx.assertHofAccess(hofId)` throws unless the Hof is one of them. `administeredHoefe` and
 * `assertHofAdministrator` are the same for the Höfe the user is AVP of, which a reviewer may be
 * of a Hof as well. `needsAdminMode` says that the user would be a reviewer with the admin login.
 */
export const hofDashboardProcedure = trpcBaseProcedure
  .use(hofDashboardEnabled)
  .use(({ ctx, next }) => {
    const accessibleHoefe = async (): Promise<HofName[]> =>
      await listAccessibleHoefe(await getPayload({ config }), ctx.user);
    const administeredHoefe = async (): Promise<HofName[]> =>
      await listAdministeredHoefe(await getPayload({ config }), ctx.user);
    const assertHofAccess = async (hofId: string): Promise<HofName> =>
      assertOneOf(await accessibleHoefe(), hofId);
    const assertHofAdministrator = async (hofId: string): Promise<HofName> =>
      assertOneOf(await administeredHoefe(), hofId);
    return next({
      ctx: {
        accessibleHoefe,
        administeredHoefe,
        assertHofAccess,
        assertHofAdministrator,
        isReviewer: isHofDashboardReviewer(ctx.user),
        needsAdminMode: lacksOnlyAdminMode({
          user: ctx.user,
          requiredRoles: HOF_DASHBOARD_REVIEWER_ROLES,
        }),
        managedRegions: getManagedRegions(ctx.user.member_group_ids ?? ctx.user.group_ids),
      },
    });
  });
