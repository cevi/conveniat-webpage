import { getAuditLog, MAX_AUDIT_EVENTS } from '@/features/hof-dashboard/api/audit-log';
import { hofDashboardProcedure } from '@/features/hof-dashboard/api/hof-dashboard-access';
import { getHofDashboardAreas } from '@/features/hof-dashboard/api/hof-dashboard-areas';
import { getHofDashboardData } from '@/features/hof-dashboard/api/hof-dashboard-data';
import {
  acceptHofArea,
  commentHofSubmission,
  reviewHofSubmission,
  withdrawHofSubmission,
} from '@/features/hof-dashboard/api/hof-dashboard-mutations';
import { getHofOverview } from '@/features/hof-dashboard/api/hof-overview';
import { getMaterialOrders } from '@/features/hof-dashboard/api/material-orders';
import { getRegionOverviews } from '@/features/hof-dashboard/api/region-overview';
import { getReviewQueue } from '@/features/hof-dashboard/api/review-queue';
import { HOF_REVIEW_CHOICES } from '@/features/hof-dashboard/constants';
import { findHoefe } from '@/features/payload-cms/payload-cms/access-rules/can-access-hof-dashboard';
import { enabledLocales, LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { createTRPCRouter, publicProcedure } from '@/trpc/init';
import config from '@payload-config';
import { TRPCError } from '@trpc/server';
import { getPayload } from 'payload';
import { z } from 'zod';

const hofIdInput = z.object({ hofId: z.string().min(1).max(64) });

/**
 * The Hof dashboard: every procedure but the two Hof lists checks that the user may open the Hof
 * it names before it reads or writes anything of it. What a Hof hands in goes through the forms
 * linked to the dashboard, which check the Hof themselves.
 */
export const hofDashboardRouter = createTRPCRouter({
  /**
   * Every Hof by name, for the Hof selection of a form. Names are public; nothing else of a
   * Hof leaves here. Not behind the dashboard's feature flag, since forms use it without it.
   */
  getHofList: publicProcedure.query(async () => await findHoefe(await getPayload({ config }))),

  /** The Höfe whose dashboard the user may open. */
  getMyHofList: hofDashboardProcedure.query(async ({ ctx }) => await ctx.accessibleHoefe()),

  /**
   * The dashboard's tabs, and where every Hof stands, for the reviewers. Asked by everyone who
   * opens the dashboard, before a Hof's dashboard, so the tab the address names is known; a
   * Hof's own people get an empty list of Höfe rather than an error, and nothing of them is read.
   * `needsAdminMode` tells an admin that the admin login is all they lack to be a reviewer.
   * `ownHoefe` are those a reviewer is AVP of, whose dashboard they also open as its own people.
   */
  getHofOverview: hofDashboardProcedure.query(async ({ ctx }) => {
    const areas = await getHofDashboardAreas(await getPayload({ config }));
    if (!ctx.isReviewer) {
      return { isReviewer: false, needsAdminMode: ctx.needsAdminMode, areas, hoefe: [] };
    }
    const { forms, hoefe } = await getHofOverview(await ctx.accessibleHoefe(), ctx.locale);
    return { isReviewer: true, areas, forms, hoefe, ownHoefe: await ctx.administeredHoefe() };
  }),

  /**
   * Where the Höfe of the regions stand that the user manages. The regions come from the
   * user's groups, never from the request, and a user without one gets an empty list.
   */
  getRegionOverviewList: hofDashboardProcedure
    .input(z.object({ locale: z.enum([LOCALE.DE, LOCALE.FR, LOCALE.EN]) }))
    .query(
      async ({ ctx, input }) =>
        await getRegionOverviews(
          ctx.managedRegions,
          enabledLocales.includes(input.locale) ? input.locale : ctx.locale,
        ),
    ),

  /** What waits for the Ressort, form by form, for the reviewers. */
  getReviewQueueList: hofDashboardProcedure
    .input(z.object({ locale: z.enum([LOCALE.DE, LOCALE.FR, LOCALE.EN]) }))
    .query(async ({ ctx, input }) => {
      if (!ctx.isReviewer) throw new TRPCError({ code: 'FORBIDDEN' });
      return await getReviewQueue(
        await ctx.accessibleHoefe(),
        enabledLocales.includes(input.locale) ? input.locale : ctx.locale,
      );
    }),

  /** Every Hof's material orders by form, for the reviewers. */
  getMaterialOrderList: hofDashboardProcedure.query(async ({ ctx }) => {
    if (!ctx.isReviewer) throw new TRPCError({ code: 'FORBIDDEN' });
    return await getMaterialOrders(await ctx.accessibleHoefe(), ctx.locale);
  }),

  /** Who did what when: of one Hof for whoever may open it, over every Hof for the reviewers. */
  getAuditLogList: hofDashboardProcedure
    .input(
      z.object({
        locale: z.enum([LOCALE.DE, LOCALE.FR, LOCALE.EN]),
        hofId: z.string().min(1).max(64).optional(),
        search: z.string().max(200).default(''),
        limit: z.number().int().min(1).max(MAX_AUDIT_EVENTS),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { hofId } = input;
      if (hofId === undefined && !ctx.isReviewer) throw new TRPCError({ code: 'FORBIDDEN' });
      return await getAuditLog({
        hoefe:
          hofId === undefined ? await ctx.accessibleHoefe() : [await ctx.assertHofAccess(hofId)],
        ofOneHof: hofId !== undefined,
        isReviewer: ctx.isReviewer,
        locale: enabledLocales.includes(input.locale) ? input.locale : ctx.locale,
        search: input.search,
        limit: input.limit,
      });
    }),

  /** Everything one Hof's dashboard shows. */
  getHofDashboard: hofDashboardProcedure
    // the page's language, so it is part of the cached query and a switch loads the texts anew
    .input(
      hofIdInput.extend({
        locale: z.enum([LOCALE.DE, LOCALE.FR, LOCALE.EN]).optional(),
        /** A reviewer's choice to see a Hof they are AVP of as its AVP. */
        asAvp: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      await (input.asAvp
        ? ctx.assertHofAdministrator(input.hofId)
        : ctx.assertHofAccess(input.hofId));
      // a language this deployment does not serve falls back to the reader's
      const locale =
        input.locale !== undefined && enabledLocales.includes(input.locale)
          ? input.locale
          : ctx.locale;
      return await getHofDashboardData(input.hofId, locale, ctx.isReviewer && !input.asAvp);
    }),

  /** Takes back a submission the Ressort has not taken up yet; for the Hof's AVP only. */
  deleteSubmission: hofDashboardProcedure
    .input(hofIdInput.extend({ submissionId: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      const hof = await ctx.assertHofAdministrator(input.hofId);
      await withdrawHofSubmission(hof, input.submissionId, {
        id: ctx.user.uuid,
        name: ctx.user.name,
      });
    }),

  /**
   * The Ressort's status on a submission, for the reviewers only, with a comment where one
   * goes along with it; without one the latest comment stays.
   */
  updateSubmissionReview: hofDashboardProcedure
    .input(
      hofIdInput.extend({
        submissionId: z.string().min(1).max(64),
        status: z.enum(HOF_REVIEW_CHOICES).optional(),
        comment: z.string().max(5000).optional(),
        final: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.isReviewer) throw new TRPCError({ code: 'FORBIDDEN' });
      const hof = await ctx.assertHofAccess(input.hofId);
      await reviewHofSubmission({
        hof,
        submissionId: input.submissionId,
        status: input.status,
        comment: input.comment,
        final: input.final,
        // the session's name already reads "First Last v/o Cevi name"
        reviewer: { id: ctx.user.uuid, name: ctx.user.name },
      });
    }),

  /** A comment of the Ressort on a submission, for the reviewers only. */
  addSubmissionComment: hofDashboardProcedure
    .input(
      hofIdInput.extend({
        submissionId: z.string().min(1).max(64),
        comment: z.string().trim().min(1).max(5000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.isReviewer) throw new TRPCError({ code: 'FORBIDDEN' });
      const hof = await ctx.assertHofAccess(input.hofId);
      await commentHofSubmission({
        hof,
        submissionId: input.submissionId,
        comment: input.comment,
        reviewer: { id: ctx.user.uuid, name: ctx.user.name },
      });
    }),

  /** Accepts everything that counts of one Hof in one area at once, for the reviewers only. */
  acceptHofArea: hofDashboardProcedure
    // a tab no form is linked to accepts nothing
    .input(hofIdInput.extend({ area: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.isReviewer) throw new TRPCError({ code: 'FORBIDDEN' });
      const hof = await ctx.assertHofAccess(input.hofId);
      return await acceptHofArea({
        hof,
        area: input.area,
        locale: ctx.locale,
        reviewer: { id: ctx.user.uuid, name: ctx.user.name },
      });
    }),
});
