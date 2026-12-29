import {
  addConceptEntry,
  conceptError,
  deleteConceptEntry,
  setConceptItemClosed,
  updateConceptEntry,
} from '@/features/concepts/api/concept-actions';
import { loadConceptFeedback } from '@/features/concepts/api/concept-feedback';
import { loadConceptHistory } from '@/features/concepts/api/concept-history';
import {
  changeConceptText,
  restoreConcept,
  undoTextChange,
} from '@/features/concepts/api/concept-text';
import type { ConceptAccess } from '@/features/concepts/api/concept-viewer';
import { resolveConceptAccess } from '@/features/concepts/api/concept-viewer';
import type { EntryAuthor } from '@/features/concepts/api/entry-author';
import { loadConceptText, loadPastConcept } from '@/features/concepts/api/load-concept-page';
import type { ConceptText } from '@/features/concepts/components/concept-context';
import {
  MAX_ENTRY_LENGTH,
  MAX_GUEST_NAME_LENGTH,
  MAX_QUOTE_LENGTH,
} from '@/features/concepts/constants';
import { MAX_TOPIC_LENGTH } from '@/features/concepts/markdown/parse-topic';
import type { ConceptViewer } from '@/features/concepts/types';
import { CONTEXT_LENGTH } from '@/features/concepts/utils/passage';
import { invariantError } from '@/trpc/error-formatter';
import { createTRPCRouter, publicProcedure } from '@/trpc/init';
import { isWithinRateLimit } from '@/trpc/middleware/rate-limit';
import { formatUserFullName } from '@/utils/format-user-name';
import config from '@payload-config';
import { cookies } from 'next/headers';
import type { BasePayload } from 'payload';
import { getPayload } from 'payload';
import { z } from 'zod';

const MINUTE_MS = 60_000;

const key = z.string().min(1).max(80);
const id = z.string().regex(/^[0-9a-f]{24}$/);
const text = z.string().trim().min(1).max(MAX_ENTRY_LENGTH);
const percent = z.number().min(0).max(100);
const time = z.iso.datetime().transform((value) => new Date(value).toISOString());

/** More topics than somebody publishes at once. */
const MAX_CHANGES = 200;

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

/** How much may be written in a minute. */
interface WriteLimits {
  name: string;
  perPerson: number;
  perGuest: number;
  perLink: number;
}

const ENTRY_LIMITS = { name: 'concept.write', perPerson: 60, perGuest: 15, perLink: 60 };
/** A text is sent as somebody types, about once a second. */
const TEXT_LIMITS = { name: 'concept.text', perPerson: 150, perGuest: 150, perLink: 600 };

/** Whoever writes, a person by their login and a guest by their browser and by their link. */
const isWithinLimits = async (
  viewer: ConceptViewer,
  { name, perPerson, perGuest, perLink }: WriteLimits,
): Promise<boolean> => {
  if (viewer.kind === 'user') {
    return isWithinRateLimit({ name, limit: perPerson, windowMs: MINUTE_MS }, viewer.userId);
  }
  // a guest can clear the cookie and count as a new one, the link stays the same
  const answers = await Promise.all([
    isWithinRateLimit(
      { name: `${name}.guest`, limit: perGuest, windowMs: MINUTE_MS },
      `${viewer.linkId}:${viewer.guestId}`,
    ),
    isWithinRateLimit(
      { name: `${name}.guestLink`, limit: perLink, windowMs: MINUTE_MS },
      viewer.linkId,
    ),
  ]);
  return answers.every(Boolean);
};

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- tRPC infers the context
const limitedProcedure = (limits: WriteLimits) =>
  conceptProcedure.use(async ({ ctx, input, next }) => {
    if (input.preview === true) {
      throw invariantError('BAD_REQUEST', 'A preview of a concept page takes no feedback');
    }
    if (!(await isWithinLimits(ctx.viewer, limits))) {
      throw conceptError('TOO_MANY_REQUESTS', 'tooMany');
    }
    return next();
  });
const writeProcedure = limitedProcedure(ENTRY_LIMITS);
const textProcedure = limitedProcedure(TEXT_LIMITS);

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

const textOf = async (payload: BasePayload, access: ConceptAccess): Promise<ConceptText> =>
  loadConceptText(payload, access, await loadConceptFeedback(payload, access.page, access.viewer));

/** The text, answers, comments and ticks on the concept pages, see `src/features/concepts`. */
export const conceptRouter = createTRPCRouter({
  getFeedback: conceptProcedure.query(({ ctx }) =>
    loadConceptFeedback(ctx.payload, ctx.page, ctx.viewer),
  ),

  /** The published text, asked for when the feedback names a newer one. */
  getText: conceptProcedure.query(({ ctx }) => textOf(ctx.payload, ctx)),

  /** Changes the text of a topic while somebody types, see `concept-text.ts`. */
  updateText: textProcedure
    .input(
      z.object({
        topic: key,
        base: z.string().max(MAX_TOPIC_LENGTH),
        text: z.string().max(MAX_TOPIC_LENGTH),
        guest: guestName.optional(),
      }),
    )
    .mutation(async ({ ctx: { payload, viewer }, input: { slug, guest, ...change } }) => {
      const page = await changeConceptText(payload, slug, change, authorOf(viewer, guest));
      return textOf(payload, { page, viewer });
    }),

  /** Every point in the history of the page. */
  getHistory: conceptProcedure.query(({ ctx: { payload, page, viewer } }) =>
    loadConceptHistory(payload, page, viewer),
  ),

  /** The page as it was at a point of its history, with what the changes of that point changed. */
  getPastPage: conceptProcedure
    .input(z.object({ at: time, changes: z.array(id).max(MAX_CHANGES) }))
    .query(({ ctx: { payload, page, viewer }, input }) =>
      loadPastConcept(payload, { page, viewer }, input),
    ),

  /** Brings the page or one topic back to what it was, see `restoreConcept`. */
  restorePage: writeProcedure
    .input(z.object({ at: time, topic: key.optional(), guest: guestName.optional() }))
    .mutation(async ({ ctx: { payload, viewer }, input: { slug, guest, ...past } }) => {
      const page = await restoreConcept(payload, slug, past, authorOf(viewer, guest));
      return textOf(payload, { page, viewer });
    }),

  /** Takes one change of the text back. */
  undoTextChange: writeProcedure
    .input(z.object({ id, guest: guestName.optional() }))
    .mutation(async ({ ctx: { payload, page, viewer }, input }) => {
      const changed = await undoTextChange(payload, page, input.id, authorOf(viewer, input.guest));
      return textOf(payload, { page: changed, viewer });
    }),

  createEntry: writeProcedure
    .input(
      z.object({
        target: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('question'), key }),
          z.object({ kind: z.literal('pin'), id }),
          z.object({ kind: z.literal('spot'), picture: key, x: percent, y: percent }),
          z.object({
            kind: z.literal('passage'),
            place: key,
            quote: z.string().trim().min(1).max(MAX_QUOTE_LENGTH),
            before: z.string().max(CONTEXT_LENGTH),
          }),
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
