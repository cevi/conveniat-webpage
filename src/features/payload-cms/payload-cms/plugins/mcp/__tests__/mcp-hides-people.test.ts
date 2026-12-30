import {
  mcpHidesPeople,
  notOverMcp,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-hides-people';
import type { Access, CollectionConfig, Config, Field, FieldAccess } from 'payload';

const everybody: Access = () => true;
const allowedField: FieldAccess = () => true;
const ownOnly: Access = () => ({ user: { equals: 'me' } });

const askField = (rule: FieldAccess, api: string): unknown =>
  rule({ req: { payloadAPI: api } } as unknown as Parameters<FieldAccess>[0]);

const readRule = async (collection: CollectionConfig): Promise<Access> => {
  const config = await mcpHidesPeople((incoming) => ({ ...incoming, collections: [collection] }))(
    {} as Config,
  );
  return config.collections?.[0]?.access?.read as Access;
};

const read = async (slug: string, api: string, rule: Access = everybody): Promise<unknown> => {
  const ask = await readRule({ slug, fields: [], access: { read: rule } });
  return ask({ req: { payloadAPI: api, user: { id: 'me' } } } as unknown as Parameters<Access>[0]);
};

describe('mcpHidesPeople', () => {
  it.each([
    'form-submissions',
    'users',
    'camp-schedule-entry',
    'documents',
    'concept-feedback',
    'a-collection-of-tomorrow',
  ])('closes %s to an MCP client, whatever the rights of its owner', async (slug) => {
    await expect(read(slug, 'MCP')).resolves.toBe(false);
  });

  it.each([
    'generic-page',
    'forms',
    'helper-jobs',
    'camp-map-annotations',
    'problem-lists',
    'images',
  ])('lets an MCP client read %s by its own rule', async (slug) => {
    await expect(read(slug, 'MCP')).resolves.toBe(true);
    await expect(read(slug, 'MCP', () => false)).resolves.toBe(false);
  });

  it.each(['REST', 'local'])('leaves the rules for %s as they are', async (api) => {
    await expect(read('form-submissions', api, ownOnly)).resolves.toEqual({
      user: { equals: 'me' },
    });
    await expect(read('form-submissions', api, () => false)).resolves.toBe(false);
  });
});

describe('the fields of a closed collection', () => {
  const email: Field = { name: 'email', type: 'email', access: { read: allowedField } };

  it.each<[string, Field]>([
    ['at the top', email],
    ['in a group', { name: 'contact', type: 'group', fields: [email] }],
    ['in a tab', { type: 'tabs', tabs: [{ label: 'Contact', fields: [email] }] }],
    ['in a block', { name: 'rows', type: 'blocks', blocks: [{ slug: 'row', fields: [email] }] }],
  ])('are closed with it, also %s, so no filter can test for a value', async (_where, field) => {
    const config = await mcpHidesPeople((incoming) => ({
      ...incoming,
      collections: [{ slug: 'users', fields: [field] }],
    }))({} as Config);
    const rules: FieldAccess[] = [];
    JSON.stringify(config.collections?.[0]?.fields, (key, value: unknown) => {
      if (key === 'read') rules.push(value as FieldAccess);
      return value;
    });
    expect(rules.map((rule) => askField(rule, 'MCP'))).toEqual([false]);
    expect(rules.map((rule) => askField(rule, 'REST'))).toEqual([true]);
  });
});

describe('notOverMcp', () => {
  it('keeps a field from MCP clients alone', () => {
    expect(askField(notOverMcp, 'MCP')).toBe(false);
    expect(askField(notOverMcp, 'REST')).toBe(true);
  });
});
