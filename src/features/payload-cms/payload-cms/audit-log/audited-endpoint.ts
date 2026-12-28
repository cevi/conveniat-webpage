import type { NewAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  auditActorOf,
  AuditLogUnavailableError,
  recordAuditEvent,
  withAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import type { Access, Endpoint, PayloadHandler, PayloadRequest } from 'payload';

const notRecorded = (): Response =>
  Response.json({ error: 'The audit log is not available, nothing was done.' }, { status: 503 });

interface EndpointSubject {
  /** the document it is about */
  targetId?: string;
  operation: string;
}

/** The names of the actions in the sidebar of a bill, sent in the body, such as `mark-paid`. */
const ACTION_NAME = /^[a-z-]{1,40}$/;

/** What a request is about, from its address and its body. */
const subjectOf = async (request: PayloadRequest, path: string): Promise<EndpointSubject> => {
  // a copy, because the handler reads the body itself
  const body: unknown =
    request.method === 'POST'
      ? await (request as unknown as Request)
          .clone()
          .json()
          .catch(() => {})
      : undefined;
  const sent = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const targetId =
    request.routeParams?.['id'] ??
    sent['participantId'] ??
    request.searchParams.get('participantId');
  const { action } = sent;
  return {
    ...(typeof targetId === 'string' ? { targetId } : {}),
    operation:
      typeof action === 'string' && ACTION_NAME.test(action)
        ? action
        : (path.split('/').at(-1) ?? path),
  };
};

/** An answer that hands out billing data: it leaves the server only once its entry is written. */
const recordedDownload =
  (
    handler: PayloadHandler,
    entity: string,
    path: string,
    isSampleWithoutTarget: boolean,
  ): PayloadHandler =>
  async (request) => {
    const response = await handler(request);
    if (!response.ok) return response;
    const { targetId, operation } = await subjectOf(request, path);
    if (targetId === undefined && isSampleWithoutTarget) return response;
    try {
      await recordAuditEvent({
        ...auditActorOf(request),
        area: 'billing',
        action: targetId === undefined ? 'exported' : 'opened',
        entity,
        ...(targetId === undefined ? {} : { targetId }),
        details: { operation },
      });
    } catch {
      return notRecorded();
    }
    return response;
  };

/** An action that changes bills: it starts only once its entry is written. */
const recordedAction =
  (handler: PayloadHandler, entity: string, path: string, access: Access): PayloadHandler =>
  async (request) => {
    // refused by the handler itself, and nothing to record
    if ((await access({ req: request })) !== true) return handler(request);
    const { targetId, operation } = await subjectOf(request, path);
    const event: NewAuditEvent = {
      ...auditActorOf(request),
      area: 'billing',
      action: 'billing-action',
      entity,
      ...(targetId === undefined ? {} : { targetId }),
      details: { operation },
    };
    try {
      return await withAuditEvent(
        event,
        async () => handler(request),
        (response) => !response.ok,
      );
    } catch (error: unknown) {
      if (error instanceof AuditLogUnavailableError) return notRecorded();
      throw error;
    }
  };

/**
 * Records every use of these billing endpoints in the audit log. A GET is a download, a POST an
 * action. The endpoints in `silent` hand out no personal data at all, and those in `samples` a
 * made-up bill unless they are asked for the one of a person.
 */
export const auditedBillingEndpoints = (
  endpoints: Endpoint[],
  {
    entity,
    access,
    silent = [],
    samples = [],
  }: {
    entity: string;
    access: Access;
    silent?: readonly string[];
    samples?: readonly string[];
  },
): Endpoint[] =>
  endpoints.map((endpoint) => {
    const { handler, method, path } = endpoint;
    if (silent.includes(path)) return endpoint;
    return {
      ...endpoint,
      handler:
        method === 'get'
          ? recordedDownload(handler, entity, path, samples.includes(path))
          : recordedAction(handler, entity, path, access),
    };
  });
