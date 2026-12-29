/**
 * @jest-environment ./jest.payload-environment.ts
 * @jest-environment-options {"packages": ["@payloadcms/plugin-mcp"]}
 */

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
// a real connection would keep Jest from exiting
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('payload', () => (globalThis as unknown as { realPayload: unknown }).realPayload);
jest.mock(
  '@payloadcms/plugin-mcp',
  () =>
    (globalThis as unknown as { realPackages: Record<string, unknown> }).realPackages[
      '@payloadcms/plugin-mcp'
    ],
);

import { mcpPluginConfiguration } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-plugin-configuration';
import type { CheckboxField, Config, Field } from 'payload';

/** The checkboxes in the group of a collection, on the key an admin edits. */
const togglesOf = async (group: string): Promise<CheckboxField[]> => {
  const config = await mcpPluginConfiguration({ collections: [] } as unknown as Config);
  const keys = config.collections?.find(({ slug }) => slug === 'payload-mcp-api-keys');
  const find = (fields: Field[]): Field[] =>
    fields.flatMap((field) => {
      if ('name' in field && field.name === group && 'fields' in field) return field.fields;
      return 'fields' in field ? find(field.fields) : [];
    });
  return find(keys?.fields ?? []).filter((field) => field.type === 'checkbox');
};

describe('the camp map on an MCP key', () => {
  it('can be read, created and updated once ticked, without the delete that is for good', async () => {
    const toggles = await togglesOf('campMapAnnotations');

    expect(toggles.map(({ name }) => name)).toStrictEqual(['find', 'create', 'update']);
    expect(toggles.map(({ defaultValue }) => defaultValue)).toStrictEqual([false, false, false]);
  });

  it('says at the writes, and only there, that they are live at once', async () => {
    const toggles = await togglesOf('campMapAnnotations');
    const descriptions = toggles.map(({ admin }) => JSON.stringify(admin?.description));

    expect(descriptions.map((text) => text.includes('no drafts'))).toStrictEqual([
      false,
      true,
      true,
    ]);
    const pageToggles = await togglesOf('genericPage');
    expect(JSON.stringify(pageToggles)).not.toContain('no drafts');
  });

  it('is deleted, drawn and published only by a key that has the tool ticked', async () => {
    const toggles = await togglesOf('payload-mcp-tool');

    expect(toggles.map(({ name, defaultValue }) => [name, defaultValue])).toStrictEqual(
      expect.arrayContaining([
        ['setPublishingStatus', false],
        ['deleteCampMapPlace', false],
        ['renderCampMap', false],
      ]),
    );
    expect(toggles.every(({ defaultValue }) => defaultValue === false)).toBe(true);
  });
});
