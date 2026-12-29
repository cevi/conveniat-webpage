import type { AuditDetails } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import type { MCPAccessSettings, MCPPluginConfig } from '@payloadcms/plugin-mcp';
import { randomUUID } from 'node:crypto';
import type { CollectionSlug, PayloadRequest, RequestContext } from 'payload';

type WithContext = Pick<PayloadRequest, 'context'>;

const KEY_ACCESS_CONTEXT = 'mcpKeyAccessSettings';
const REQUEST_ID_CONTEXT = 'mcpRequestId';

const keySettingsOf = ({ context }: WithContext): MCPAccessSettings | undefined =>
  context[KEY_ACCESS_CONTEXT] as MCPAccessSettings | undefined;

/**
 * Keeps the calling key's settings on the request, for the custom tools and the audit log, and
 * gives the request an id of its own, by which the entries of the audit log about it belong together.
 *
 * The plugin checks a key's per-collection toggles only when it registers its own tools, and
 * hands a custom tool nothing but the request. Without this, a key limited to `generic-page`
 * could still publish `helper-jobs` as long as its owner may.
 */
export const rememberKeyAccessSettings: NonNullable<MCPPluginConfig['overrideAuth']> = async (
  request,
  getDefaultMcpAccessSettings,
) => {
  const settings = await getDefaultMcpAccessSettings();
  request.context[KEY_ACCESS_CONTEXT] = settings;
  request.context[REQUEST_ID_CONTEXT] = randomUUID();
  return settings;
};

/**
 * The context a custom tool gives its own local operations, so that the audit log knows the key
 * behind them. The hooks for MCP requests look at `payloadAPI` and leave these operations alone.
 */
export const keyContextOf = (request: WithContext): RequestContext => ({
  [KEY_ACCESS_CONTEXT]: keySettingsOf(request),
  [REQUEST_ID_CONTEXT]: request.context[REQUEST_ID_CONTEXT],
});

/** The id of the MCP key a request was made with, or undefined for every other request. */
export const mcpKeyIdOf = (request: WithContext): string | undefined => {
  const id = (keySettingsOf(request) as { id?: unknown } | undefined)?.id;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : undefined;
};

/** Which key and which MCP request something was done with, for an entry of the audit log. */
export const mcpOriginOf = (request: WithContext): Pick<AuditDetails, 'mcpKey' | 'mcpRequest'> => {
  const mcpKey = mcpKeyIdOf(request);
  const mcpRequest = request.context[REQUEST_ID_CONTEXT];
  return {
    ...(mcpKey === undefined ? {} : { mcpKey }),
    ...(typeof mcpRequest === 'string' ? { mcpRequest } : {}),
  };
};

/** The group name the plugin gives a collection's toggles on the key, e.g. `helperJobs`. */
export const toKeyGroupName = (slug: string): string =>
  slug.replaceAll(/-(.)/g, (_match, character: string) => character.toUpperCase());

/** Whether the key behind a request has a toggle of a collection ticked. */
export const keyMay = (
  request: WithContext,
  operation: 'find' | 'update',
  collection: CollectionSlug,
): boolean => {
  const settings = keySettingsOf(request) as Record<string, unknown> | undefined;
  const group = settings?.[toKeyGroupName(collection)] as Record<string, unknown> | undefined;
  return group?.[operation] === true;
};

/** Whether the key behind a request has one of our own tools ticked. */
export const keyMayUseTool = (request: WithContext, tool: string): boolean => {
  const settings = keySettingsOf(request) as Record<string, unknown> | undefined;
  const tools = settings?.['payload-mcp-tool'] as Record<string, unknown> | undefined;
  return tools?.[tool] === true;
};
