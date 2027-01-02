/**
 * @jest-environment ./jest.payload-environment.ts
 * @jest-environment-options {"packages": ["@payloadcms/plugin-mcp"]}
 */

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [],
    CEVIDB_GROUP_LOGISTICS_TEAM: [],
    CEVIDB_GROUP_LVZ: [],
    BILLING_ADMIN_GROUP_ID: [],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));
jest.mock('payload', () => (globalThis as unknown as { realPayload: unknown }).realPayload);
jest.mock(
  '@payloadcms/plugin-mcp',
  () =>
    (globalThis as unknown as { realPackages: Record<string, unknown> }).realPackages[
      '@payloadcms/plugin-mcp'
    ],
);
const create = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: { create: (...input: unknown[]): unknown => create(...input) as unknown },
  },
}));
const hincrby = jest.fn();
jest.mock('@/lib/db/redis', () => ({
  redis: { hincrby: (...input: unknown[]): unknown => hincrby(...input) as unknown },
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({ error: jest.fn(), info: jest.fn() }),
}));

import type { NewAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { mcpPluginConfiguration } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-plugin-configuration';
import type { Config, Field, PayloadRequest, SanitizedConfig } from 'payload';
import { buildConfig } from 'payload';

type Entry = NewAuditEvent & { outcome: string };

const PLACE = '6b32b93fe821bbcac4cab0c8';
const SECRET = 'Kim Beispiel';
const slugs = ['generic-page', 'forms', 'helper-jobs', 'camp-map-annotations', 'concept-pages'];

const find = jest.fn();
const findByID = jest.fn();
const update = jest.fn();
let config: SanitizedConfig;
let ownTools: string[];

const toolNames = (fields: Field[], isTool = false): string[] =>
  fields.flatMap((field) => {
    if (isTool && 'name' in field) return [field.name];
    if (!('fields' in field)) return [];
    return toolNames(field.fields, 'name' in field && field.name === 'payload-mcp-tool');
  });

const everyRight = { create: true, find: true, update: true };

const keyDocument = (): object => ({
  id: 'key-1',
  user: { id: 'u1' },
  genericPage: everyRight,
  campMapAnnotations: everyRight,
  'payload-mcp-tool': Object.fromEntries(ownTools.map((name) => [name, true])),
});

interface Sent {
  body?: unknown;
  key?: string;
  method?: 'GET' | 'POST';
  query?: string;
  headers?: Record<string, string>;
}

const send = async ({
  body,
  key = 'valid',
  method = 'POST',
  query = '',
  headers,
}: Sent): Promise<Response> => {
  const request = new Request(`http://localhost/api/mcp${query}`, {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...headers,
    },
    ...(method === 'GET' ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  const endpoint = config.endpoints.find(
    (candidate) => candidate.path === '/mcp' && candidate.method === method.toLowerCase(),
  );
  const logger = { error: jest.fn(), info: jest.fn(), warn: jest.fn() };
  const payload = {
    config,
    secret: 'test',
    db: { defaultIDType: 'text' },
    logger,
    find,
    findByID,
    update,
  };
  const answer = await endpoint?.handler(
    Object.assign(request, {
      context: {},
      i18n: { language: 'en', t: (name: string) => name },
      query: Object.fromEntries(new URL(request.url).searchParams),
      payload,
    }) as unknown as PayloadRequest,
  );
  if (answer === undefined) throw new Error('no endpoint');
  return answer;
};

const message = (method: string, params?: object): object => ({
  jsonrpc: '2.0',
  ...(method.startsWith('notifications/') ? {} : { id: 1 }),
  method,
  ...(params === undefined ? {} : { params }),
});
const callOf = (name: string, input: object = {}): object =>
  message('tools/call', { name, arguments: input });

const entries = (): Entry[] => create.mock.calls.map(([{ data }]: [{ data: Entry }]) => data);
const summary = (): unknown[] =>
  entries().map(({ details, entity, outcome, targetId }) => [
    details?.operation,
    entity,
    targetId,
    outcome,
  ]);

beforeAll(async () => {
  config = await buildConfig({
    secret: 'test',
    db: { defaultIDType: 'text', init: () => ({}) },
    collections: [
      { slug: 'users', auth: true, fields: [] },
      ...slugs.map((slug) => ({ slug, fields: [{ name: 'title', type: 'text' }] })),
    ],
    plugins: [mcpPluginConfiguration],
  } as unknown as Config);
  const keys = config.collections.find(({ slug }) => slug === 'payload-mcp-api-keys');
  ownTools = toolNames(keys?.fields ?? []);
});

beforeEach(() => {
  jest.clearAllMocks();
  create.mockResolvedValue({});
  hincrby.mockResolvedValue(1);
  update.mockResolvedValue({ id: PLACE, title: 'Hauptbühne' });
  findByID.mockImplementation(({ collection }: { collection: string }) =>
    Promise.resolve(
      collection === 'users'
        ? { id: 'u1', fullName: 'Lea Muster', nickname: 'Funke', groups: [{ id: 541 }] }
        : { id: PLACE },
    ),
  );
  find.mockImplementation(({ collection }: { collection: string }) =>
    Promise.resolve({
      docs: collection === 'payload-mcp-api-keys' ? [keyDocument()] : [],
      totalDocs: 0,
      page: 1,
      totalPages: 1,
    }),
  );
});

describe('the audit log of the MCP server', () => {
  it('says who asked for what, with which key', async () => {
    await send({ body: callOf('findCampMapAnnotations', { id: PLACE }) });
    expect(entries()).toEqual([
      {
        id: expect.any(String) as string,
        createdAt: expect.any(Date) as Date,
        actorId: 'u1',
        actorName: 'Lea Muster v/o Funke',
        actorRoles: ['full-admin'],
        channel: 'mcp',
        area: 'mcp',
        action: 'mcp-request',
        outcome: 'done',
        entity: 'collections/camp-map-annotations',
        targetId: PLACE,
        details: {
          operation: 'findCampMapAnnotations',
          mcpKey: 'key-1',
          mcpRequest: expect.any(String) as string,
        },
      },
    ]);
  });

  it.each(['initialize', 'ping', 'tools/list', 'notifications/initialized'])(
    'records %s, which calls no tool',
    async (method) => {
      const parameters = {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: SECRET, version: '1' },
      };
      await send({ body: message(method, method === 'initialize' ? parameters : undefined) });
      expect(summary()).toEqual([[method, 'mcp', undefined, 'done']]);
    },
  );

  it('records a client that asks for a stream, which there is none of', async () => {
    const answer = await send({ method: 'GET' });
    expect(answer.status).toBe(405);
    expect(summary()).toEqual([['open-stream', 'mcp', undefined, 'failed']]);
  });

  it('knows each of our own tools', async () => {
    expect(ownTools.length).toBeGreaterThan(0);
    for (const name of ownTools) await send({ body: callOf(name) });
    const recorded = new Set(entries().map(({ details }) => details?.operation));
    expect([...recorded]).toEqual(ownTools);
  });

  it('writes a second entry with the same request when a call fails', async () => {
    findByID.mockImplementation(({ collection }: { collection: string }) =>
      collection === 'users' ? Promise.resolve({ id: 'u1' }) : Promise.reject(new Error('gone')),
    );
    await send({ body: callOf('findCampMapAnnotations', { id: PLACE }) });
    expect(entries().map(({ outcome }) => outcome)).toEqual(['done', 'failed']);
    const [announced, failed] = entries();
    expect(failed?.details).toEqual(announced?.details);
  });

  it.each<[string, Sent, unknown[]]>([
    [
      'a tool the key does not have',
      { body: callOf('findForms') },
      ['findForms', 'collections/forms', undefined],
    ],
    ['a tool there is none of', { body: callOf(SECRET) }, ['tools/call', 'mcp', undefined]],
    ['a method there is none of', { body: message(SECRET) }, ['unknown', 'mcp', undefined]],
    [
      'an id that is a text',
      { body: callOf('deleteCampMapPlace', { id: [SECRET] }) },
      ['deleteCampMapPlace', 'collections/camp-map-annotations', undefined],
    ],
    [
      'a collection that is a text',
      { body: callOf('setPublishingStatus', { collection: SECRET, id: SECRET }) },
      ['setPublishingStatus', 'mcp', undefined],
    ],
  ])('records %s as failed, without what the client sent', async (_what, sent, expected) => {
    await send(sent);
    expect(summary()).toEqual([
      [...expected, 'done'],
      [...expected, 'failed'],
    ]);
    expect(JSON.stringify(entries())).not.toContain(SECRET);
  });

  it.each<[string, unknown]>([
    ['several messages at once', [callOf('findCampMapAnnotations'), callOf('findGenericPage')]],
    ['what is no JSON', SECRET],
  ])('refuses %s and records that', async (_what, body) => {
    await expect(send({ body })).rejects.toMatchObject({ status: 400 });
    expect(summary()).toEqual([['unknown', 'mcp', undefined, 'failed']]);
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('is not switched off by anything a client sends', async () => {
    await send({
      body: callOf('findGenericPage'),
      query: '?autosave=true&draft=true',
      headers: { 'next-router-prefetch': '1' },
    });
    expect(summary()).toEqual([['findGenericPage', 'collections/generic-page', undefined, 'done']]);
  });

  it('does nothing when the entry cannot be written', async () => {
    create.mockRejectedValue(new Error('no database'));
    await expect(send({ body: callOf('deleteCampMapPlace', { id: PLACE }) })).rejects.toMatchObject(
      { status: 503 },
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('only counts a wrong key, which has nobody behind it', async () => {
    find.mockResolvedValue({ docs: [] });
    await expect(send({ body: message('tools/list'), key: 'wrong' })).rejects.toMatchObject({
      status: 401,
    });
    expect(create).not.toHaveBeenCalled();
    expect(hincrby.mock.calls).toEqual([[expect.any(String), 'wrong', 1]]);
  });

  it('refuses a missing key also when it cannot be counted', async () => {
    hincrby.mockRejectedValue(new Error('no redis'));
    await expect(send({ body: message('tools/list'), key: '' })).rejects.toMatchObject({
      status: 401,
    });
    expect(hincrby.mock.calls).toEqual([[expect.any(String), 'missing', 1]]);
  });
});
