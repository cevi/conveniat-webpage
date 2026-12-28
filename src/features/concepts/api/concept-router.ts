import {
  addConceptEntry,
  conceptError,
  deleteConceptEntry,
  type EntryAuthor,
  setConceptItemClosed,
  updateConceptEntry,
} from '@/features/concepts/api/concept-actions';
import { loadConceptFeedback } from '@/features/concepts/api/concept-feedback';
import { resolveConceptAccess } from '@/features/concepts/api/concept-viewer';
import { MAX_ENTRY_LENGTH, MAX_GUEST_NAME_LENGTH } from '@/features/concepts/constants';
import type { ConceptViewer } from '@/features/concepts/types';
import { invariantError } from '@/trpc/error-formatter';
import { createTRPCRouter, publicProcedure } from '@/trpc/init';
import { isWithinRateLimit } from '@/trpc/middleware/rate-limit';
import { formatUserFullName } from '@/utils/format-user-name';
import config from '@payload-config';
import { cookies } from 'next/headers';
import { getPayload } from 'payload';
import { z } from 'zod';

const MINUTE_MS = 60_000;

const key = z.string().min(1).max(80);
const id = z.string().regex(/^[0-9a-f]{24}$/);
const text = z.string().trim().min(1).max(MAX_ENTRY_LENGTH);
const percent = z.number().min(0).max(100);

/** One line of text without anything that could break out of a line. */
const namePart = z
  .string()
  .max(MAX_GUEST_NAME_LENGTH)
  .transform((value) => value.replaceAll(/[\p{C}\s]+/gu, ' ').trim());

/** Who a guest says they are. The page keeps it in the browser and sends it with every entry. */
const guestName = z.object({ firstName: namePart, lastName: namePart, ceviName: namePart });

/**
 * A page is open to people without a login, so its procedures are public and every one of them
 * asks here first. The refusal is a 403 and never a 401: a 401 signs the person out and leaves
 * the page, and with it the text somebody is typing.
 */
const conceptProcedure = publicProcedure
  .input(z.object({ slug: key, preview: z.boolean().optional() }))
  .use(async ({ ctx, input, next }) => {
    const payload = await getPayload({ config });
    const access = await resolveConceptAccess(payload, {
      slug: input.slug,
      user: ctx.user,
      cookies: await cookies(),
      wantsDraft: input.preview === true,
    });
    if (access === undefined) throw conceptError('FORBIDDEN', 'noAccess');
    return next({ ctx: { payload, ...access } });
  });

/** Whoever writes, a person by their login and a guest by their browser and by their link. */
const isWithinLimits = async (viewer: ConceptViewer): Promise<boolean> => {
  if (viewer.kind === 'user') {
    return isWithinRateLimit(
      { name: 'concept.write', limit: 60, windowMs: MINUTE_MS },
      viewer.userId,
    );
  }
  // a guest can clear the cookie and count as a new one, the link stays the same
  const answers = await Promise.all([
    isWithinRateLimit(
      { name: 'concept.guestWrite', limit: 15, windowMs: MINUTE_MS },
      `${viewer.linkId}:${viewer.guestId}`,
    ),
    isWithinRateLimit(
      { name: 'concept.guestLinkWrite', limit: 60, windowMs: MINUTE_MS },
      viewer.linkId,
    ),
  ]);
  return answers.every(Boolean);
};

const writeProcedure = conceptProcedure.use(async ({ ctx, input, next }) => {
  if (input.preview === true) {
    throw invariantError('BAD_REQUEST', 'A preview of a concept page takes no feedback');
  }
  if (!(await isWithinLimits(ctx.viewer))) throw conceptError('TOO_MANY_REQUESTS', 'tooMany');
  return next();
});

const authorOf = (
  viewer: ConceptViewer,
  guest: z.infer<typeof guestName> | undefined,
): EntryAuthor => {
  if (viewer.kind === 'user') return { viewer, name: viewer.name };
  if (guest === undefined || guest.firstName === '' || guest.lastName === '') {
    throw conceptError('BAD_REQUEST', 'nameMissing');
  }
  const name = formatUserFullName(`${guest.firstName} ${guest.lastName}`, guest.ceviName);
  return { viewer, name };
};

/** The answers, comments and ticks on the concept pages, see `src/features/concepts`. */
export const conceptRouter = createTRPCRouter({
  getFeedback: conceptProcedure.query(({ ctx }) =>
    loadConceptFeedback(ctx.payload, ctx.page, ctx.viewer),
  ),

  createEntry: writeProcedure
    .input(
      z.object({
        target: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('question'), key }),
          z.object({ kind: z.literal('pin'), id }),
          z.object({ kind: z.literal('spot'), picture: key, x: percent, y: percent }),
        ]),
        text,
        guest: guestName.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { payload, page, viewer } = ctx;
      await addConceptEntry(payload, page, input.target, input.text, authorOf(viewer, input.guest));
      return loadConceptFeedback(payload, page, viewer);
    }),

  updateEntry: writeProcedure
    .input(z.object({ id, text }))
    .mutation(async ({ ctx: { payload, page, viewer }, input }) => {
      await updateConceptEntry(payload, page, input.id, input.text, viewer);
      return loadConceptFeedback(payload, page, viewer);
    }),

  deleteEntry: writeProcedure
    .input(z.object({ id }))
    .mutation(async ({ ctx: { payload, page, viewer }, input }) => {
      await deleteConceptEntry(payload, page, input.id, viewer);
      return loadConceptFeedback(payload, page, viewer);
    }),

  /** Ticks a task, or marks a question or a comment as "geklärt", and back. */
  setItemClosed: writeProcedure
    .input(
      z.object({
        target: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('question'), key }),
          z.object({ kind: z.literal('task'), key }),
          z.object({ kind: z.literal('pin'), id }),
        ]),
        isClosed: z.boolean(),
      }),
    )
    .mutation(async ({ ctx: { payload, page, viewer }, input }) => {
      if (viewer.kind !== 'user') {
        throw invariantError('FORBIDDEN', 'A guest cannot tick or settle anything');
      }
      const author = { viewer, name: viewer.name };
      await setConceptItemClosed(payload, page, input.target, input.isClosed, author);
      return loadConceptFeedback(payload, page, viewer);
    }),
});
