import type { HofLogAction } from '@/features/hof-dashboard/constants';
import type { HofReviewer } from '@/features/hof-dashboard/payload-cms/hooks/record-hof-review';
import { parseMaterialAnswer } from '@/features/payload-cms/components/form/utils/material-list';
import type { FormSubmission } from '@/features/payload-cms/payload-types';
import { formatUserFullName } from '@/utils/format-user-name';
import type { Payload, PayloadRequest } from 'payload';

/** One thing that changed: from empty when it is new, to empty when it is gone. */
export interface HofLogChange {
  field: string;
  label?: string;
  from?: string;
  to?: string;
}

export interface HofLogInput {
  action: HofLogAction;
  actor: HofReviewer | undefined;
  hofId?: string | undefined;
  formId?: string | undefined;
  submissionId?: string | undefined;
  changes?: HofLogChange[];
  reviews?: FormSubmission['hofReviewLog'];
}

/** Longest value kept; more is a text somebody reads in its place. */
const MAX_VALUE = 1000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A stored value as text; an object too complex for one line says nothing but that it changed. */
export const textOfValue = (value: unknown): string | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'string') {
    const lines = parseMaterialAnswer(value);
    const text =
      lines === undefined
        ? value
        : lines.map(({ id, name, quantity }) => `${name ?? id}: ${quantity}`).join(', ');
    return text.slice(0, MAX_VALUE);
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString();
  // a localized text, as it is stored
  if (isRecord(value) && Object.values(value).every((text) => typeof text === 'string')) {
    const texts = Object.entries(value) as [string, string][];
    if (texts.every(([locale]) => ['de', 'fr', 'en'].includes(locale))) {
      return texts
        .map(([locale, text]) => (texts.length === 1 ? text : `${locale}: ${text}`))
        .join(', ')
        .slice(0, MAX_VALUE);
    }
  }
  return undefined;
};

const plain = (value: unknown): string =>
  value === undefined || value === null || value === '' || value === false
    ? ''
    : JSON.stringify(value);

/** Whether two stored values say the same, a missing one and an empty one alike. */
export const sameValue = (a: unknown, b: unknown): boolean => {
  return plain(a) === plain(b);
};

/** A change of one field, if it changed. */
export const changeOf = (
  field: string,
  before: unknown,
  after: unknown,
  label?: string,
): HofLogChange[] => {
  if (sameValue(before, after)) return [];
  const from = textOfValue(before);
  const to = textOfValue(after);
  return [
    {
      field,
      ...(label === undefined ? {} : { label }),
      ...(from === undefined ? {} : { from }),
      ...(to === undefined ? {} : { to }),
    },
  ];
};

/** Who makes a change: named by the dashboard in the context, or signed in to the admin panel. */
export const actorOf = (
  request: PayloadRequest,
  context: Record<string, unknown>,
): HofReviewer | undefined => {
  const named = context['hofReviewer'] as HofReviewer | undefined;
  if (named !== undefined) return named;
  const { user } = request;
  if (user === null) return undefined;
  // an API key is no user to point at
  if ((user.collection as string) !== 'users') return { id: '', name: `API (${user.collection})` };
  const { fullName, nickname } = user as { fullName?: string; nickname?: string | null };
  return { id: user.id, name: formatUserFullName(fullName, nickname) };
};

/**
 * Adds an entry to the log. What it records has happened, so a failure is logged as an error and
 * fails nothing. Inside a hook, `request` makes it part of the same transaction.
 */
export const writeHofLog = async (
  payload: Payload,
  { action, actor, hofId, formId, submissionId, changes = [], reviews }: HofLogInput,
  request?: PayloadRequest,
): Promise<void> => {
  const shared = {
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
    ...(request === undefined ? {} : { req: request }),
  } as const;
  try {
    const [hof, form] = await Promise.all([
      hofId === undefined
        ? undefined
        : payload.findByID({ collection: 'hoefe', id: hofId, select: { name: true }, ...shared }),
      formId === undefined
        ? undefined
        : payload.findByID({
            collection: 'forms',
            id: formId,
            locale: 'de',
            select: { title: true },
            trash: true,
            ...shared,
          }),
    ]);
    await payload.create({
      collection: 'hof-dashboard-log',
      data: {
        action,
        actor: actor === undefined || actor.id === '' ? null : actor.id,
        actorName: actor?.name ?? '',
        hof: hof?.id ?? null,
        hofName: hof?.name ?? '',
        form: form?.id ?? null,
        formTitle: form?.title ?? '',
        submission: submissionId ?? '',
        changes,
        ...(reviews === undefined || reviews === null || reviews.length === 0 ? {} : { reviews }),
      },
      depth: 0,
      overrideAccess: true,
      ...(request === undefined ? {} : { req: request }),
    });
  } catch (error) {
    payload.logger.error({ err: error, msg: 'Could not write the Hof dashboard log', action });
  }
};
