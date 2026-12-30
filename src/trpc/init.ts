import { withAdminPanelRights } from '@/features/payload-cms/payload-cms/access-rules/admin-rights-lifetime';
import { hasAccessToThisUser, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import prisma from '@/lib/db/prisma';
import { formatTRPCError } from '@/trpc/error-formatter';
import { traceProcedure } from '@/trpc/middleware/tracing';
import {
  type HitobitoNextAuthUser,
  HitobitoNextAuthUserSchema,
} from '@/types/hitobito-next-auth-user';
import { auth } from '@/utils/auth';
import { isValidNextAuthUser } from '@/utils/auth-helpers';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
import { createLogger } from '@/utils/server-logger';
import { initTRPC, TRPCError } from '@trpc/server';
import { cache } from 'react';
import superjson from 'superjson';
import { z } from 'zod';

const logger = createLogger('trpc:context');

export const createTRPCContext = cache(async () => {
  const session = await auth();
  let sessionUser: HitobitoNextAuthUser | undefined;

  if (session?.user) {
    if (isValidNextAuthUser(session.user)) {
      sessionUser = session.user;
    } else {
      const result = HitobitoNextAuthUserSchema.safeParse(session.user);
      if (!result.success) {
        logger.warn('Session rejected, it does not match the expected schema', {
          'session.schema.error': JSON.stringify(z.treeifyError(result.error)),
        });
      }
    }
  }

  const locale = await getLocaleFromCookies();
  return { user: sessionUser, locale, prisma: prisma };
});

export type Context = Awaited<ReturnType<typeof createTRPCContext>>;
const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter: formatTRPCError,
});

// Base router and procedure helpers
export const middleware = t.middleware;
export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;

/**
 * Applied to the base procedure so that every query and mutation is traced and timed,
 * including the ones that fail in an auth middleware below — a burst of 403s is worth
 * seeing, and a procedure that is only slow because the session lookup is slow would
 * otherwise measure as fast.
 */
const tracing = t.middleware(
  async ({ ctx, path, type, next }) =>
    await traceProcedure({ path, type, next, userId: ctx.user?.uuid }),
);

export const publicProcedure = t.procedure.use(tracing);

/**
 * `UNAUTHORIZED` (401), not `FORBIDDEN` (403): the request carries no valid
 * session, so the client has to re-authenticate. The tRPC client turns a 401
 * into a sign out plus a redirect to `/entrypoint`; a 403 is treated as "signed
 * in but not allowed" and is deliberately left alone, so returning it here
 * meant an expired session was never cleaned up.
 */
const isAuthed = t.middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: `User not authenticated. User: ${ctx.user}`,
    });
  }

  return next({
    ctx: {
      user: ctx.user,
    },
  });
});

export const trpcBaseProcedure = publicProcedure.use(isAuthed);

/** Lets a request through only if the user belongs to one of `requiredRoles`. */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- tRPC narrows `ctx.user` only through the inferred middleware type
export const requireRoles = (requiredRoles: Roles[]) =>
  t.middleware(({ ctx, next }) => {
    // not signed in at all -> 401, see `isAuthed`
    if (!ctx.user) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: 'User not authenticated.',
      });
    }

    const hasAccess = hasAccessToThisUser({
      user: ctx.user,
      requiredRoles,
    });

    // signed in, but lacking the required role -> 403, and no sign out
    if (!hasAccess) {
      throw new TRPCError({ code: 'FORBIDDEN' });
    }

    return next({
      ctx: {
        user: ctx.user,
      },
    });
  });

/**
 * The rights of the admin panel for the procedures that serve it: once the login is older than
 * they last, the user lacks the groups that give them, as in Payload, see
 * `admin-rights-lifetime.ts`. The procedures of the app check the session's groups as they are.
 */
const adminPanelRights = t.middleware(({ ctx, next }) => {
  if (!ctx.user) return next();
  return next({
    ctx: { user: withAdminPanelRights(ctx.user, Math.floor(Date.now() / 1000)) },
  });
});

/** For tools of the admin panel that the full admins and the web core team use. */
export const trpcAdminProcedure = publicProcedure
  .use(adminPanelRights)
  .use(requireRoles([Roles.FullAdmin, Roles.WebCoreTeam]));

/** For data only full admins may see, like what any one person was sent. */
export const trpcFullAdminProcedure = publicProcedure
  .use(adminPanelRights)
  .use(requireRoles([Roles.FullAdmin]));
