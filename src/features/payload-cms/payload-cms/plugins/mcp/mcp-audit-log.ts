import type { NewAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { MCP_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  auditActorOf,
  recordAuditEvent,
  recordFailedAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import {
  mcpOriginOf,
  toKeyGroupName,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import type {
  CollectionSlug,
  Config,
  Endpoint,
  PayloadHandler,
  PayloadRequest,
  Plugin,
} from 'payload';
import { APIError } from 'payload';

/*
Every request with a valid MCP key is in the audit log. Its entry is written once the key is known
and before anything runs, so a request that cannot be recorded does nothing. One that fails after
that gets a second entry that says so, like every change made with `withAuditEvent`. What a request saved has
entries of its own from the hooks, with the same `mcpRequest` id.

A client chooses everything in a request, so an entry takes only what is known here: the names of
methods, tools and collections, and ids.
*/

const METHODS: ReadonlySet<string> = new Set([
  'completion/complete',
  'initialize',
  'logging/setLevel',
  'notifications/cancelled',
  'notifications/initialized',
  'notifications/progress',
  'notifications/roots/list_changed',
  'ping',
  'prompts/get',
  'prompts/list',
  'resources/list',
  'resources/read',
  'resources/subscribe',
  'resources/templates/list',
  'resources/unsubscribe',
  'tools/call',
  'tools/list',
]);

/** Our own tools and the collection each is about; the publishing tool is told which one. */
const OWN_TOOLS: ReadonlyMap<string, CollectionSlug | undefined> = new Map([
  ['setPublishingStatus', undefined],
  ['deleteCampMapPlace', 'camp-map-annotations'],
  ['renderCampMap', 'camp-map-annotations'],
  ['getConceptList', 'concept-pages'],
  ['getConcept', 'concept-pages'],
  ['getConceptFeedback', 'concept-pages'],
  ['updateConceptSection', 'concept-pages'],
  ['createConceptImage', 'concept-pages'],
  ['createConceptReply', 'concept-pages'],
  ['updateConceptItem', 'concept-pages'],
  ['exportConcept', 'concept-pages'],
]);

const DOCUMENT_ID = /^[\da-f]{24}$/i;

const ANNOUNCED_CONTEXT = 'announcedMcpRequest';

interface AnnouncedRequest {
  event: NewAuditEvent;
  /** whether the answer has to hold a result; a notification gets none */
  expectsResult: boolean;
}

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const collectionOfTool = (tool: string, input: Fields, slugs: string[]): string | undefined => {
  const generatedFor = /^(?:create|delete|find|update)(.+)$/.exec(tool)?.[1];
  return OWN_TOOLS.has(tool)
    ? (OWN_TOOLS.get(tool) ?? slugs.find((slug) => slug === input['collection']))
    : slugs.find((slug) => {
        const name = toKeyGroupName(slug);
        return `${name.charAt(0).toUpperCase()}${name.slice(1)}` === generatedFor;
      });
};

/** The id of the document a call names. The concept tools name their page by its address. */
const documentIdOf = async (
  { payload }: PayloadRequest,
  collection: string | undefined,
  { id, page }: Fields,
): Promise<string | undefined> => {
  if (collection !== 'concept-pages' || typeof page !== 'string') {
    return typeof id === 'string' && DOCUMENT_ID.test(id) ? id : undefined;
  }
  const { docs } = await payload.find({
    collection,
    where: { slug: { equals: page } },
    depth: 0,
    limit: 1,
    pagination: false,
    select: { slug: true },
  });
  return docs[0]?.id;
};

const subjectOf = async (
  request: PayloadRequest,
  message: Fields | undefined,
): Promise<Pick<NewAuditEvent, 'entity' | 'targetId'> & { operation: string }> => {
  if (request.method === 'GET') return { entity: MCP_ENTITY, operation: 'open-stream' };
  const { method, params } = message ?? {};
  if (typeof method !== 'string' || !METHODS.has(method)) {
    return { entity: MCP_ENTITY, operation: 'unknown' };
  }
  const { name: tool, arguments: sent } = isObject(params) ? params : {};
  if (method !== 'tools/call' || typeof tool !== 'string') {
    return { entity: MCP_ENTITY, operation: method };
  }
  const input = isObject(sent) ? sent : {};
  const slugs = request.payload.config.collections.map(({ slug }) => slug);
  const collection = collectionOfTool(tool, input, slugs);
  if (collection === undefined && !OWN_TOOLS.has(tool)) {
    return { entity: MCP_ENTITY, operation: method };
  }
  const targetId = await documentIdOf(request, collection, input);
  return {
    entity: collection === undefined ? MCP_ENTITY : `collections/${collection}`,
    ...(targetId === undefined ? {} : { targetId }),
    operation: tool,
  };
};

/**
 * Writes the entry of a request, as soon as its key is known. Refuses the request when the entry
 * cannot be written, and when it is not a single message: the MCP specification has no batches, and
 * several calls in one request would share one entry.
 *
 * @param request - the request, with the key's settings remembered on it
 * @param user - the owner of the key
 */
export const announceMcpRequest = async (
  request: PayloadRequest,
  user: PayloadRequest['user'],
): Promise<void> => {
  // a copy, because the plugin reads the body itself
  const body: unknown =
    request.method === 'GET'
      ? undefined
      : await (request as unknown as Request)
          .clone()
          .json()
          .catch(() => {});
  const message = isObject(body) ? body : undefined;
  const { operation, ...subject } = await subjectOf(request, message);
  const { context, payloadAPI } = request;
  const event: NewAuditEvent = {
    ...auditActorOf({ context, payloadAPI, user }),
    area: 'mcp',
    action: 'mcp-request',
    ...subject,
    details: { operation, ...mcpOriginOf(request) },
  };
  // the plugin answers no GET, and the rest is refused below
  const isRefused = message === undefined;
  try {
    await recordAuditEvent(event, isRefused ? 'failed' : 'done');
  } catch {
    throw new APIError('The audit log is not available, nothing was done.', 503);
  }
  if (isRefused) {
    if (request.method === 'GET') return;
    throw new APIError('Send one JSON-RPC message per request.', 400);
  }
  request.context[ANNOUNCED_CONTEXT] = {
    event,
    expectsResult: !String(message['method']).startsWith('notifications/'),
  } satisfies AnnouncedRequest;
};

/** The JSON-RPC answer in a response, which is a stream of events or plain JSON. */
const answerIn = (body: string): Fields | undefined => {
  const parts = body.startsWith('{')
    ? [body]
    : body
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice('data:'.length));
  for (const part of parts) {
    try {
      const message: unknown = JSON.parse(part);
      if (isObject(message) && ('result' in message || 'error' in message)) return message;
    } catch {
      // a keep-alive or another event without a message
    }
  }
  return undefined;
};

/**
 * Whether a request did not do what it was for. The tools of the plugin and our own say so in their
 * text, without the flag the protocol has for it.
 */
const hasFailed = async (response: Response, expectsResult: boolean): Promise<boolean> => {
  if (!response.ok) return true;
  if (!expectsResult) return false;
  const result = answerIn(await response.clone().text())?.['result'];
  if (!isObject(result) || result['isError'] === true) return true;
  const content: unknown[] = Array.isArray(result['content']) ? result['content'] : [];
  const text = content.find((part): part is { text: string } =>
    Boolean(isObject(part) && typeof part['text'] === 'string'),
  )?.text;
  if (text === undefined) return false;
  // an update of several documents counts the ones that failed in its third line
  return /^(?:Error\b|❌)/.test(text) || /^Errors: [1-9]/m.test(text.slice(0, 200));
};

const recordFailure =
  (handler: PayloadHandler): PayloadHandler =>
  async (request) => {
    const announced = (): AnnouncedRequest | undefined =>
      request.context[ANNOUNCED_CONTEXT] as AnnouncedRequest | undefined;
    try {
      const response = await handler(request);
      const { event, expectsResult } = announced() ?? {};
      if (event !== undefined && (await hasFailed(response, expectsResult === true))) {
        await recordFailedAuditEvent(event);
      }
      return response;
    } catch (error: unknown) {
      const { event } = announced() ?? {};
      if (event !== undefined) await recordFailedAuditEvent(event);
      throw error;
    }
  };

/**
 * Says in the audit log which MCP requests failed, see {@link announceMcpRequest}.
 *
 * @param plugin - the configured `mcpPlugin`, whose responses are complete when they are returned
 * @returns the plugin with its `/mcp` endpoints wrapped
 */
export const mcpRecordsFailures =
  (plugin: Plugin): Plugin =>
  async (incomingConfig: Config): Promise<Config> => {
    const config = await plugin(incomingConfig);
    return {
      ...config,
      endpoints: (config.endpoints ?? []).map((endpoint: Endpoint): Endpoint =>
        endpoint.path === '/mcp'
          ? { ...endpoint, handler: recordFailure(endpoint.handler) }
          : endpoint,
      ),
    };
  };
