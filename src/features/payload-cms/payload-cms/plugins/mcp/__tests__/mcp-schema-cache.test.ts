/**
 * @jest-environment ./jest.payload-environment.ts
 * @jest-environment-options {"packages": ["@payloadcms/plugin-mcp"]}
 */

// The plugin builds its schemas with the real Payload, see `jest.payload-environment.ts`
jest.mock('payload', () => (globalThis as unknown as { realPayload: unknown }).realPayload);

import type { MCPAccessSettings } from '@payloadcms/plugin-mcp';
import type { JSONSchema4 } from 'json-schema';
import type { BaseDatabaseAdapter, Payload, PayloadRequest, SanitizedConfig } from 'payload';
import { buildConfig } from 'payload';

interface Tool {
  name: string;
  inputSchema: { properties: Record<string, { description?: string }> };
}

/** Payload runs this each time it builds the schemas, so its calls count the builds. */
const onBuild = jest.fn(({ jsonSchema }: { jsonSchema: JSONSchema4 }) => jsonSchema);

const MAY_CREATE = { genericPage: { create: true } };
const MAY_CREATE_AND_UPDATE = { genericPage: { create: true, update: true } };

const { mcpPlugin } = (
  globalThis as unknown as {
    realPackages: { '@payloadcms/plugin-mcp': typeof import('@payloadcms/plugin-mcp') };
  }
).realPackages['@payloadcms/plugin-mcp'];

const buildTestConfig = async (): Promise<SanitizedConfig> => {
  return buildConfig({
    secret: 'test',
    db: {
      defaultIDType: 'text',
      init: () => ({}) as unknown as BaseDatabaseAdapter,
    },
    collections: [
      { slug: 'users', auth: true, fields: [] },
      {
        slug: 'generic-page',
        fields: [
          {
            name: 'title',
            type: 'text',
            // Payload prefers English, so only a description without it depends on the language.
            admin: { description: { de: 'Titel', fr: 'Titre' } },
            typescriptSchema: [onBuild],
          },
        ],
      },
    ],
    plugins: [
      mcpPlugin({
        collections: { 'generic-page': { enabled: { create: true, update: true } } },
        // the key's toggles, which the plugin otherwise reads from the database
        overrideAuth: (request) => request.context['toggles'] as MCPAccessSettings,
      }),
    ],
  });
};

/** Asks the MCP endpoint for its tools, as a client with the given toggles and language. */
const listTools = async (
  config: SanitizedConfig,
  toggles: Record<string, unknown>,
  language = 'en',
): Promise<Tool[]> => {
  const request = new Request('http://localhost/api/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  const endpoint = config.endpoints.find(
    ({ path, method }) => path === '/mcp' && method === 'post',
  );
  const response = await endpoint?.handler(
    Object.assign(request, {
      context: { toggles: { user: { id: 'editor-1' }, ...toggles } },
      i18n: { language, t: (key: string) => key },
      payload: { config, db: { defaultIDType: 'text' } } as unknown as Payload,
    }) as unknown as PayloadRequest,
  );
  // the answer is a single server-sent event
  const body = await response?.text();
  const message = body?.split('data: ')[1] ?? '';
  return (JSON.parse(message) as { result: { tools: Tool[] } }).result.tools;
};

const names = (tools: Tool[]): string[] => tools.map(({ name }) => name);
const titleDescription = (tools: Tool[]): string | undefined =>
  tools[0]?.inputSchema.properties['title']?.description;

describe('schemas of the MCP tools', () => {
  let config: SanitizedConfig;

  beforeEach(async () => {
    config = await buildTestConfig();
  });

  it('are built once, not for every request', async () => {
    onBuild.mockClear();
    const first = await listTools(config, MAY_CREATE_AND_UPDATE);
    const builds = onBuild.mock.calls.length;
    const second = await listTools(config, MAY_CREATE_AND_UPDATE);

    expect(builds).toBeGreaterThan(0);
    expect(onBuild).toHaveBeenCalledTimes(builds);
    expect(second).toStrictEqual(first);
  });

  it('do not carry the tools of one key over to another', async () => {
    expect(names(await listTools(config, MAY_CREATE_AND_UPDATE))).toStrictEqual([
      'createGenericPage',
      'updateGenericPage',
    ]);
    expect(names(await listTools(config, MAY_CREATE))).toStrictEqual(['createGenericPage']);
    expect(names(await listTools(config, MAY_CREATE_AND_UPDATE))).toStrictEqual([
      'createGenericPage',
      'updateGenericPage',
    ]);
  });

  it('are described in the language of the request', async () => {
    expect(titleDescription(await listTools(config, MAY_CREATE, 'de'))).toBe('Titel');
    expect(titleDescription(await listTools(config, MAY_CREATE, 'fr'))).toBe('Titre');
    expect(titleDescription(await listTools(config, MAY_CREATE, 'de'))).toBe('Titel');
  });

  it('are built again for a new config, as after a reload in development', async () => {
    await listTools(config, MAY_CREATE);
    onBuild.mockClear();
    await listTools(await buildTestConfig(), MAY_CREATE);

    expect(onBuild).toHaveBeenCalled();
  });
});
