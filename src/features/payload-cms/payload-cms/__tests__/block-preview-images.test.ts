jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

jest.mock('@payloadcms/richtext-lexical', () => ({
  lexicalEditor: jest.fn(() => ({})),
  defaultEditorLexicalConfig: {},
  HeadingFeature: jest.fn(),
  OrderedListFeature: jest.fn(),
  UnorderedListFeature: jest.fn(),
}));

jest.mock('@/features/payload-cms/payload-cms/plugins/lexical-editor', () => ({
  minimalEditorFeatures: [],
}));

import { formFieldsTab } from '@/features/payload-cms/payload-cms/plugins/form/tabs/form-fields-tab';
import { mainContentField } from '@/features/payload-cms/payload-cms/shared-fields/main-content-field';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Block, Field } from 'payload';

/** Every block an editor can add in these fields, the ones nested in other blocks included. */
const collectBlocks = (fields: Field[]): Block[] =>
  fields.flatMap((field) => {
    if (field.type === 'blocks') {
      return field.blocks.flatMap((block) => [block, ...collectBlocks(block.fields)]);
    }
    if (field.type === 'tabs') return field.tabs.flatMap((tab) => collectBlocks(tab.fields));
    return 'fields' in field ? collectBlocks(field.fields) : [];
  });

const getPreviewUrl = (block: Block): string | undefined => {
  const thumbnail = block.admin?.images?.thumbnail;
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- most blocks still set it
  return (typeof thumbnail === 'string' ? thumbnail : thumbnail?.url) ?? block.imageURL;
};

describe('preview images in the block picker', () => {
  const blocks = new Map(
    collectBlocks([mainContentField, ...formFieldsTab.fields]).map((block) => [block.slug, block]),
  );

  it.each([...blocks])('%s has a preview image that exists', (_slug, block) => {
    const url = getPreviewUrl(block);

    expect(url).toMatch(/^\/admin-block-images\/.+\.png$/);
    expect(existsSync(path.join(process.cwd(), 'public', url ?? ''))).toBe(true);
  });
});
