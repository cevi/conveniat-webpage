import { mcpRefusesIrreversibleWrites } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-refuse-irreversible-writes';
import type { CollectionBeforeOperationHook, CollectionConfig, Config, Plugin } from 'payload';

jest.mock('payload', () => ({ APIError: class APIError extends Error {} }));

const pages: CollectionConfig = { slug: 'generic-page', fields: [], versions: { drafts: true } };
const places: CollectionConfig = { slug: 'camp-map-annotations', fields: [], trash: true };

interface Call {
  args: Record<string, unknown>;
  api?: string;
  operation?: string;
  overrideAccess?: boolean;
}

const run = async (
  collection: CollectionConfig,
  { args, api = 'MCP', operation = 'update', overrideAccess = false }: Call,
): Promise<unknown> => {
  const plugin: Plugin = (config) => ({ ...config, collections: [collection] });
  const config = await mcpRefusesIrreversibleWrites(plugin)({} as Config);
  const hook = config.collections?.[0]?.hooks?.beforeOperation?.at(-1);
  return hook?.({
    args,
    collection,
    operation,
    overrideAccess,
    req: { payloadAPI: api },
  } as unknown as Parameters<CollectionBeforeOperationHook>[0]);
};

const TRASHED = { deletedAt: '2027-07-24T00:00:00.000Z' };

describe('mcpRefusesIrreversibleWrites', () => {
  it('lets a client update one place by id', async () => {
    const args = { id: 'place-1', data: { title: 'Trinkwasser' } };
    expect(await run(places, { args })).toBe(args);
  });

  it('lets a client create a place', async () => {
    const args = { data: { title: 'Trinkwasser' } };
    expect(await run(places, { args, operation: 'create' })).toBe(args);
  });

  it.each([places, pages])('refuses to trash a document of $slug', async (collection) => {
    await expect(run(collection, { args: { id: '1', data: TRASHED } })).rejects.toThrow(/trash/);
  });

  it('lets a client take a document out of the trash', async () => {
    const args = { id: 'place-1', data: { deletedAt: null } };
    expect(await run(places, { args })).toBe(args);
  });

  it('refuses to change many live places at once', async () => {
    await expect(run(places, { args: { where: {}, data: { color: 'f64955' } } })).rejects.toThrow(
      /one document at a time/,
    );
  });

  it('allows a bulk update where it only writes drafts', async () => {
    const args = { where: {}, data: { title: 'x' } };
    expect(await run(pages, { args })).toBe(args);
  });

  it('leaves the admin panel and our own hooks alone', async () => {
    const args = { where: {}, data: TRASHED };
    expect(await run(places, { args, api: 'REST' })).toBe(args);
    expect(await run(places, { args, overrideAccess: true })).toBe(args);
  });
});
