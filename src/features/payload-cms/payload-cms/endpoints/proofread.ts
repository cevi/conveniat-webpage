import { environmentVariables } from '@/config/environment-variables';
import { canUseWritingAids } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { getLocalizedFieldPaths } from '@/features/payload-cms/payload-cms/services/field-introspection';
import {
  collectProofreadSegments,
  ProofreadUnavailableError,
  proofreadWithGemini,
  type ProofreadFailure,
} from '@/features/payload-cms/payload-cms/services/gemini-proofread';
import type { ProofreadResponse } from '@/features/payload-cms/payload-cms/utils/proofread';
import { defineCounter, defineHistogram } from '@/lib/telemetry/metrics';
import type { Field, PayloadHandler, PayloadRequest } from 'payload';
import { z } from 'zod';

type ProofreadOutcome = 'findings' | 'clean' | ProofreadFailure;

const proofreads = defineCounter<{ outcome: ProofreadOutcome }>({
  scope: 'payload-cms',
  name: 'cms_proofread_total',
  description: 'Proofreading checks in the publish dialog, by outcome',
});

const proofreadDuration = defineHistogram<{ outcome: ProofreadOutcome }>({
  scope: 'payload-cms',
  name: 'cms_proofread_duration_seconds',
  description: 'How long an editor waited for a proofreading check before publishing, by outcome',
  // Flash answers in fifteen to twenty seconds; after twenty-five Flash-Lite takes over, and at
  // forty-five the check gives up
  buckets: [2, 5, 8, 12, 16, 20, 25, 30, 35, 40, 45, 50],
});

const requestSchema = z
  .object({
    collection: z.string().optional(),
    global: z.string().optional(),
    locale: z.enum(['de', 'fr', 'en']),
    // the unsaved form state, so the check sees what is about to be published
    data: z.record(z.string(), z.unknown()),
  })
  .refine((body) => (body.collection === undefined) !== (body.global === undefined), {
    message: 'Name either a collection or a global',
  });

/** The fields of the collection or global the form belongs to, if it exists. */
const fieldsOf = (
  payload: PayloadRequest['payload'],
  { collection, global }: { collection?: string | undefined; global?: string | undefined },
): Field[] | undefined => {
  if (collection === undefined) {
    return payload.config.globals.find((config) => config.slug === global)?.fields;
  }
  if (!(collection in payload.collections)) return undefined;
  return payload.collections[collection as keyof typeof payload.collections].config.fields;
};

/**
 * Proofreads the form state of one locale with Gemini before an editor publishes it.
 *
 * It reads nothing from the database: the caller sends the text, and the collection or global
 * only tells which of its fields are text. Without a `GEMINI_API_KEY` it answers `disabled`,
 * and the dialog shows nothing.
 */
export const proofreadHandler: PayloadHandler = async (request) => {
  if (!canUseWritingAids({ req: request })) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const apiKey = environmentVariables.GEMINI_API_KEY;
  if (apiKey === undefined || apiKey === '') {
    return Response.json({ status: 'disabled' } satisfies ProofreadResponse);
  }

  let json: unknown;
  try {
    json = await request.json?.();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
  const { collection, global, locale, data } = parsed.data;

  const { payload } = request;
  const fields = fieldsOf(payload, parsed.data);
  if (fields === undefined) {
    return Response.json({ error: 'Collection or global not found' }, { status: 404 });
  }

  const { segments, truncated } = collectProofreadSegments(
    data,
    getLocalizedFieldPaths(fields),
    locale,
  );
  if (segments.length === 0) {
    return Response.json({ status: 'done', findings: [], truncated } satisfies ProofreadResponse);
  }

  const started = performance.now();
  const record = (outcome: ProofreadOutcome): void => {
    proofreads.add(1, { outcome });
    proofreadDuration.record((performance.now() - started) / 1000, { outcome });
  };
  try {
    const { model, findings } = await proofreadWithGemini(segments, locale, apiKey);
    record(findings.length > 0 ? 'findings' : 'clean');
    payload.logger.debug(
      { collection, global, locale, model, segments: segments.length, findings: findings.length },
      'Proofread a document before publishing',
    );
    return Response.json({ status: 'done', findings, truncated } satisfies ProofreadResponse);
  } catch (error) {
    record(error instanceof ProofreadUnavailableError ? error.reason : 'failed');
    // publishing goes on without the check, so this is worth a look but no alarm
    payload.logger.warn(
      { err: error, collection, global, locale },
      'Proofreading before publishing failed',
    );
    return Response.json({ error: 'Proofreading unavailable' }, { status: 503 });
  }
};
