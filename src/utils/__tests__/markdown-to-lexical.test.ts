import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical';

import {
  convertLexicalToMarkdown,
  convertMarkdownToLexical,
  isEditableAsMarkdown,
} from '@/utils/markdown-to-lexical';

/**
 * Builds a minimal Lexical editor state around the given root children.
 * Mirrors the shape Payload returns for a `richText` field.
 */
const editorStateOf = (children: unknown[]): SerializedEditorState =>
  ({
    root: {
      type: 'root',
      version: 1,
      children,
      direction: 'ltr',
      format: '',
      indent: 0,
    },
  }) as unknown as SerializedEditorState;

const paragraphOf = (...textNodes: { text: string; format: number }[]): unknown => ({
  type: 'paragraph',
  version: 1,
  children: textNodes.map(({ text, format }) => ({
    type: 'text',
    version: 1,
    text,
    format,
    detail: 0,
    mode: 'normal',
    style: '',
  })),
  direction: 'ltr',
  format: '',
  indent: 0,
  textFormat: 0,
  textStyle: '',
});

describe('convertLexicalToMarkdown', () => {
  // Regression: `target_group` on `camp-schedule-entry` is an optional, localized
  // richText field and the config sets `localization.fallback: false`, so Payload
  // returns `undefined` whenever an organiser left it empty. Dereferencing `.root`
  // threw `Cannot read properties of undefined (reading 'root')`, which failed the
  // whole `schedule.getCourseStatus` query and silently stripped the admin UI
  // (edit button, participant list, group-chat link) from the course detail page.
  it.each([
    ['undefined', undefined],
    ['null', null],
  ])('returns an empty string for an unset editor state (%s)', (_label, editorState) => {
    expect(convertLexicalToMarkdown(editorState)).toBe('');
  });

  it('returns an empty string for an editor state without a root', () => {
    expect(convertLexicalToMarkdown({} as unknown as SerializedEditorState)).toBe('');
  });

  it('returns an empty string for an empty document', () => {
    expect(convertLexicalToMarkdown(editorStateOf([]))).toBe('');
  });

  it('converts a plain paragraph', () => {
    expect(
      convertLexicalToMarkdown(editorStateOf([paragraphOf({ text: 'Hello', format: 0 })])),
    ).toBe('Hello');
  });

  it('converts inline formatting', () => {
    const state = editorStateOf([
      paragraphOf(
        { text: 'normal ', format: 0 },
        { text: 'bold', format: 1 },
        { text: ' ', format: 0 },
        { text: 'italic', format: 2 },
        { text: ' ', format: 0 },
        { text: 'both', format: 3 },
      ),
    ]);

    expect(convertLexicalToMarkdown(state)).toBe('normal **bold** *italic* ***both***');
  });

  it('separates paragraphs with a blank line', () => {
    const state = editorStateOf([
      paragraphOf({ text: 'First', format: 0 }),
      paragraphOf({ text: 'Second', format: 0 }),
    ]);

    expect(convertLexicalToMarkdown(state)).toBe('First\n\nSecond');
  });

  it('converts bullet lists', () => {
    const state = editorStateOf([
      {
        type: 'list',
        version: 1,
        listType: 'bullet',
        start: 1,
        tag: 'ul',
        children: [
          {
            type: 'listitem',
            version: 1,
            children: [paragraphOf({ text: 'one', format: 0 })],
            direction: 'ltr',
            format: '',
            indent: 0,
            value: 1,
          },
          {
            type: 'listitem',
            version: 1,
            children: [paragraphOf({ text: 'two', format: 0 })],
            direction: 'ltr',
            format: '',
            indent: 0,
            value: 2,
          },
        ],
        direction: 'ltr',
        format: '',
        indent: 0,
      },
    ]);

    expect(convertLexicalToMarkdown(state)).toBe('- one\n- two');
  });

  it('tolerates a list item with no paragraph child', () => {
    const state = editorStateOf([
      {
        type: 'list',
        version: 1,
        listType: 'bullet',
        start: 1,
        tag: 'ul',
        children: [
          {
            type: 'listitem',
            version: 1,
            children: [],
            direction: 'ltr',
            format: '',
            indent: 0,
            value: 1,
          },
        ],
        direction: 'ltr',
        format: '',
        indent: 0,
      },
    ]);

    expect(convertLexicalToMarkdown(state)).toBe('- ');
  });
});

describe('convertMarkdownToLexical', () => {
  it('round-trips paragraphs and inline formatting', () => {
    const markdown = 'A **bold** word\n\nAnd *italic* text';

    expect(convertLexicalToMarkdown(convertMarkdownToLexical(markdown))).toBe(markdown);
  });

  it('round-trips bullet lists', () => {
    const markdown = '- one\n- two';

    expect(convertLexicalToMarkdown(convertMarkdownToLexical(markdown))).toBe(markdown);
  });

  it('keeps a video through an edit, as its link on a line of its own', () => {
    const markdown =
      'Schaut das Video vor dem Spiel.\n\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ';
    const state = convertMarkdownToLexical(markdown);

    expect(state.root.children[1]).toMatchObject({
      type: 'block',
      fields: {
        blockType: 'youtubeEmbed',
        links: [{ link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
      },
    });
    expect(convertLexicalToMarkdown(state)).toBe(markdown);
  });

  it('puts consecutive video links in one block and leaves a link inside text as text', () => {
    const state = convertMarkdownToLexical(
      'https://youtu.be/dQw4w9WgXcQ\nhttps://youtube.com/shorts/abcdefghijk\nSiehe https://youtu.be/dQw4w9WgXcQ',
    );

    expect(state.root.children).toHaveLength(2);
    expect(state.root.children[0]).toMatchObject({
      type: 'block',
      fields: {
        links: [
          { link: 'https://youtu.be/dQw4w9WgXcQ' },
          { link: 'https://youtube.com/shorts/abcdefghijk' },
        ],
      },
    });
    expect(state.root.children[1]).toMatchObject({ type: 'paragraph' });
  });

  it('produces an empty document for an empty string', () => {
    expect(convertLexicalToMarkdown(convertMarkdownToLexical(''))).toBe('');
  });
});

const textOf = (text: string, format = 0): unknown => ({ type: 'text', text, format });
const block = (type: string, children: unknown[], more: object = {}): unknown => ({
  type,
  children,
  format: '',
  indent: 0,
  ...more,
});

describe('an edit of a text written in the admin panel', () => {
  const listOf = (listType: string, ...items: unknown[][]): unknown =>
    block(
      'list',
      items.map((children) => block('listitem', children)),
      { listType, tag: listType === 'number' ? 'ol' : 'ul' },
    );
  const linkOf = (fields: object): unknown => block('link', [textOf('der Seite')], { fields });

  it.each([
    ['a heading', block('heading', [textOf('Ablauf')], { tag: 'h3' }), '### Ablauf'],
    [
      'a link',
      block('paragraph', [
        textOf('Mehr auf '),
        linkOf({ linkType: 'custom', url: 'https://cevi.ch/spiel', newTab: false }),
        textOf('.'),
      ]),
      'Mehr auf [der Seite](https://cevi.ch/spiel).',
    ],
    [
      'a line break',
      block('paragraph', [textOf('Zeile eins '), { type: 'linebreak' }, textOf('zwei', 1)]),
      'Zeile eins \n**zwei**',
    ],
    [
      'a bullet list',
      listOf('bullet', [textOf('Seil')], [textOf('Helm', 1)]),
      '- Seil\n- **Helm**',
    ],
  ])('keeps %s', (_label, node, markdown) => {
    const state = editorStateOf([block('paragraph', []), node]);

    expect(convertLexicalToMarkdown(state).trim()).toBe(markdown);
    expect(isEditableAsMarkdown(state)).toBe(true);
  });

  it.each([
    ['a numbered list', listOf('number', [textOf('Seil')])],
    ['a nested list', listOf('bullet', [textOf('Seil')], [listOf('bullet', [textOf('lang')])])],
    ['underlined words', block('paragraph', [textOf('wichtig', 8)])],
    ['a large heading', block('heading', [textOf('Ablauf')], { tag: 'h2' })],
    ['centred text', block('paragraph', [textOf('Mitte')], { format: 'center' })],
    [
      'a link to a page',
      block('paragraph', [linkOf({ linkType: 'internal', doc: { value: '1' } })]),
    ],
    ['stars that are no formatting', block('paragraph', [textOf('3 * 4 * 5')])],
  ])('is refused where it would lose %s', (_label, node) => {
    expect(isEditableAsMarkdown(editorStateOf([node]))).toBe(false);
  });

  it('is possible where nothing is written yet', () => {
    expect(isEditableAsMarkdown(null)).toBe(true);
  });

  it('writes list items the way the admin panel does, so the text opens there', () => {
    const [list] = convertMarkdownToLexical('- Seil').root.children;
    expect(list).toMatchObject({ children: [{ children: [{ type: 'text', text: 'Seil' }] }] });
  });
});
