import type {
  SerializedEditorState,
  SerializedLexicalNode,
} from '@payloadcms/richtext-lexical/lexical';

interface TextNode {
  type: 'text';
  version: 1;
  text: string;
  format: number; // 0=normal, 1=bold, 2=italic, 3=bold+italic
  detail: number;
  mode: 'normal';
  style: string;
}

interface LinkNode {
  type: 'link';
  version: 3;
  id: string;
  children: TextNode[];
  fields: { linkType: 'custom'; url: string; newTab: boolean };
  direction: 'ltr';
  format: '';
  indent: number;
}

interface LineBreakNode {
  type: 'linebreak';
  version: 1;
}

type InlineNode = TextNode | LinkNode | LineBreakNode;

interface HeadingNode {
  type: 'heading';
  version: 1;
  tag: 'h3';
  children: InlineNode[];
  direction: 'ltr';
  format: '';
  indent: number;
}

interface ParagraphNode {
  type: 'paragraph';
  version: 1;
  children: SerializedLexicalNode[];
  direction: 'ltr' | 'rtl' | null;
  format: '' | 'left' | 'center' | 'right' | 'justify';
  indent: number;
  textFormat: number;
  textStyle: string;
}

interface ListItemNode {
  type: 'listitem';
  version: 1;
  children: SerializedLexicalNode[];
  direction: 'ltr' | null;
  format: '';
  indent: number;
  value: number;
}

interface ListNode {
  type: 'list';
  version: 1;
  listType: 'bullet' | 'number';
  start: number;
  tag: 'ul' | 'ol';
  children: ListItemNode[];
  direction: 'ltr' | null;
  format: '';
  indent: number;
}

interface YoutubeEmbedBlockNode {
  type: 'block';
  version: 2;
  format: '';
  fields: {
    id: string;
    blockName: string;
    blockType: 'youtubeEmbed';
    links: { id: string; link: string }[];
  };
}

/** A line that is nothing but a YouTube link stands for an embedded video. */
const YOUTUBE_LINE_PATTERN =
  /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[\w-]{11}\S*$/;

/** A new id in the shape Payload gives blocks and array rows. */
const createObjectId = (): string =>
  Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

/**
 * Converts simple Markdown text to Lexical JSON format.
 * Supports:
 * - Paragraphs (blank lines separate paragraphs, a single new line breaks the line)
 * - Headings: lines starting with "### "
 * - Bold: **text**
 * - Italic: *text*
 * - Links: [text](https://...)
 * - Bullet lists: lines starting with "- " or "* "
 * - YouTube videos: lines holding nothing but a YouTube link, consecutive ones in one block
 */
export function convertMarkdownToLexical(markdown: string): SerializedEditorState {
  const lines = markdown.split('\n');
  const children: SerializedLexicalNode[] = [];

  let currentListItems: ListItemNode[] = [];
  let currentVideoLinks: string[] = [];
  let currentParagraph: InlineNode[] = [];

  const flushParagraph = (): void => {
    if (currentParagraph.length > 0) {
      children.push(createParagraphNode(currentParagraph));
      currentParagraph = [];
    }
  };

  const flushVideos = (): void => {
    if (currentVideoLinks.length > 0) {
      const blockNode: YoutubeEmbedBlockNode = {
        type: 'block',
        version: 2,
        format: '',
        fields: {
          id: createObjectId(),
          blockName: '',
          blockType: 'youtubeEmbed',
          links: currentVideoLinks.map((link) => ({ id: createObjectId(), link })),
        },
      };
      children.push(blockNode);
      currentVideoLinks = [];
    }
  };

  const flushList = (): void => {
    if (currentListItems.length > 0) {
      const listNode: ListNode = {
        type: 'list',
        version: 1,
        listType: 'bullet',
        start: 1,
        tag: 'ul',
        children: currentListItems,
        direction: 'ltr',
        format: '',
        indent: 0,
      };
      children.push(listNode);
      currentListItems = [];
    }
  };

  for (const line of lines) {
    const trimmedLine = line.trim();

    if (YOUTUBE_LINE_PATTERN.test(trimmedLine)) {
      flushList();
      flushParagraph();
      currentVideoLinks.push(trimmedLine);
      continue;
    }
    flushVideos();

    // Check for bullet list item
    if (/^[-*]\s+/.test(trimmedLine)) {
      flushParagraph();
      const content = trimmedLine.replace(/^[-*]\s+/, '');
      const listItem: ListItemNode = {
        type: 'listitem',
        version: 1,
        children: parseInlineFormatting(content),
        direction: 'ltr',
        format: '',
        indent: 0,
        value: currentListItems.length + 1,
      };
      currentListItems.push(listItem);
    } else if (trimmedLine.startsWith('### ')) {
      flushList();
      flushParagraph();
      children.push(createHeadingNode(parseInlineFormatting(trimmedLine.slice(4).trim())));
    } else if (trimmedLine === '') {
      flushList();
      flushParagraph();
    } else {
      flushList();
      if (currentParagraph.length > 0) currentParagraph.push({ type: 'linebreak', version: 1 });
      currentParagraph.push(...parseInlineFormatting(trimmedLine));
    }
  }

  flushParagraph();
  flushList();
  flushVideos();

  return {
    root: {
      type: 'root',
      version: 1,
      children,
      direction: 'ltr',
      format: '',
      indent: 0,
    },
  };
}

function createHeadingNode(children: InlineNode[]): HeadingNode {
  return {
    type: 'heading',
    version: 1,
    tag: 'h3',
    children,
    direction: 'ltr',
    format: '',
    indent: 0,
  };
}

function createParagraphNode(children: InlineNode[]): ParagraphNode {
  return {
    type: 'paragraph',
    version: 1,
    children,
    direction: 'ltr',
    format: '',
    indent: 0,
    textFormat: 0,
    textStyle: '',
  };
}

/** [text](https://...), the only links a text written here can hold. */
const LINK_PATTERN = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

/** Links, and the bold and italic text in and around them. */
function parseInlineFormatting(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(LINK_PATTERN)) {
    const [whole, label = '', url = ''] = match;
    if (match.index > lastIndex)
      nodes.push(...parseTextFormatting(text.slice(lastIndex, match.index)));
    nodes.push({
      type: 'link',
      version: 3,
      id: createObjectId(),
      children: parseTextFormatting(label),
      fields: { linkType: 'custom', url, newTab: false },
      direction: 'ltr',
      format: '',
      indent: 0,
    });
    lastIndex = match.index + whole.length;
  }
  if (lastIndex < text.length || nodes.length === 0)
    nodes.push(...parseTextFormatting(text.slice(lastIndex)));
  return nodes;
}

/**
 * Parse text formatting (bold, italic) from text.
 * **bold**, *italic*, ***bold+italic***
 */
function parseTextFormatting(text: string): TextNode[] {
  const nodes: TextNode[] = [];
  // Regex to match bold (**...**), italic (*...*), or bold+italic (***...***)
  // We process bold+italic first, then bold, then italic
  const regex = /(\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    // Add any text before this match as normal text
    if (match.index > lastIndex) {
      nodes.push(createTextNode(text.slice(lastIndex, match.index), 0));
    }

    if (match[2]) {
      // Bold + Italic: ***text***
      nodes.push(createTextNode(match[2], 3));
    } else if (match[3]) {
      // Bold: **text**
      nodes.push(createTextNode(match[3], 1));
    } else if (match[4]) {
      // Italic: *text*
      nodes.push(createTextNode(match[4], 2));
    }

    lastIndex = regex.lastIndex;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    nodes.push(createTextNode(text.slice(lastIndex), 0));
  }

  // If no matches, return the whole text as normal
  if (nodes.length === 0) {
    nodes.push(createTextNode(text, 0));
  }

  return nodes;
}

function createTextNode(text: string, format: number): TextNode {
  return {
    type: 'text',
    version: 1,
    text,
    format,
    detail: 0,
    mode: 'normal',
    style: '',
  };
}

/**
 * Converts Lexical JSON to simple Markdown.
 * This is the reverse operation for pre-filling the editor.
 *
 * Accepts `null`/`undefined` because optional (and localized, with
 * `fallback: false`) richText fields come back unset from Payload — an absent
 * value is an empty document, not an error.
 */
export function convertLexicalToMarkdown(
  editorState: SerializedEditorState | null | undefined,
): string {
  // Guard `root` too: stored documents predating the current editor config
  // are not guaranteed to match the generated type.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  const rootChildren = editorState?.root?.children;
  if (!rootChildren || rootChildren.length === 0) return '';

  return rootChildren.map((node) => blockToMarkdown(node)).join('\n\n');
}

/** A node as it is stored, which may be of a kind or a shape this file does not write. */
interface AnyNode {
  type: string;
  tag?: string;
  text?: string;
  format?: number | string;
  indent?: number;
  listType?: string;
  children?: AnyNode[];
  fields?: {
    blockType?: string;
    links?: { link?: unknown }[] | null;
    linkType?: string;
    url?: string | null;
    newTab?: boolean | null;
  };
}

/** The content of a list item: the editor writes it directly, older texts hold a paragraph. */
const listItemContent = (item: AnyNode): AnyNode[] => {
  const [first] = item.children ?? [];
  return item.children?.length === 1 && first?.type === 'paragraph'
    ? (first.children ?? [])
    : (item.children ?? []);
};

/** The links of a video block that are filled in. */
const videoLinksOf = (node: AnyNode): string[] =>
  (Array.isArray(node.fields?.links) ? node.fields.links : [])
    .map(({ link }) => link)
    .filter((link): link is string => typeof link === 'string' && link.trim() !== '');

const blockToMarkdown = (node: AnyNode): string => {
  switch (node.type) {
    case 'paragraph': {
      return inlineToMarkdown(node.children);
    }
    case 'heading': {
      return `### ${inlineToMarkdown(node.children)}`;
    }
    case 'list': {
      return (node.children ?? [])
        .map((item) => `- ${inlineToMarkdown(listItemContent(item))}`)
        .join('\n');
    }
    case 'block': {
      // a video stays one link per line, so saving an edit keeps it
      return node.fields?.blockType === 'youtubeEmbed' ? videoLinksOf(node).join('\n') : '';
    }
    default: {
      return '';
    }
  }
};

/** What surrounds text of a format: 0=normal, 1=bold, 2=italic, 3=bold+italic. */
const MARKERS = new Map<unknown, string>([
  [1, '**'],
  [2, '*'],
  [3, '***'],
]);

const inlineToMarkdown = (nodes: AnyNode[] | undefined): string =>
  (nodes ?? [])
    .map((node) => {
      switch (node.type) {
        case 'text': {
          const marker = MARKERS.get(node.format) ?? '';
          return `${marker}${node.text ?? ''}${marker}`;
        }
        case 'linebreak': {
          return '\n';
        }
        case 'link':
        case 'autolink': {
          const label = inlineToMarkdown(node.children);
          const url = node.fields?.url ?? '';
          return url === '' ? label : `[${label}](${url})`;
        }
        default: {
          return '';
        }
      }
    })
    .join('');

/** What a reader sees of inline content, with neighbouring text of one format as one piece. */
const describeInline = (nodes: AnyNode[] | undefined): unknown[] => {
  const pieces: unknown[][] = [];
  for (const node of nodes ?? []) {
    if (node.type === 'text') {
      const last = pieces.at(-1);
      if (last?.[0] === 'text' && last[1] === (node.format ?? 0)) {
        last[2] = `${String(last[2])}${node.text ?? ''}`;
      } else if ((node.text ?? '') !== '') pieces.push(['text', node.format ?? 0, node.text]);
    } else if (node.type === 'link' || node.type === 'autolink') {
      const { linkType, url, newTab } = node.fields ?? {};
      pieces.push([
        'link',
        linkType ?? 'custom',
        url,
        newTab === true,
        describeInline(node.children),
      ]);
    } else pieces.push([node.type]);
  }
  // the space at the start and the end of a line is not shown
  for (const [index, piece] of pieces.entries()) {
    if (piece[0] !== 'text') continue;
    const before = pieces[index - 1];
    const after = pieces[index + 1];
    if (before === undefined || before[0] === 'linebreak') piece[2] = String(piece[2]).trimStart();
    if (after === undefined || after[0] === 'linebreak') piece[2] = String(piece[2]).trimEnd();
  }
  return pieces.filter((piece) => piece[0] !== 'text' || piece[2] !== '');
};

/** What a reader sees of a text, whatever ids, versions and defaults its nodes carry. */
const describeBlocks = (editorState: SerializedEditorState | null | undefined): unknown[] =>
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  ((editorState?.root?.children ?? []) as unknown as AnyNode[])
    .map((node): unknown[] => {
      const look = [
        node.type,
        node.tag,
        // the two names of the default alignment
        node.format === 'left' || node.format === 'start' ? '' : (node.format ?? ''),
        node.indent ?? 0,
      ];
      if (node.type === 'list') {
        return [
          ...look,
          node.listType,
          (node.children ?? []).map((item) => describeInline(listItemContent(item))),
        ];
      }
      if (node.type === 'block') {
        return [...look, node.fields?.blockType, videoLinksOf(node).map((link) => link.trim())];
      }
      return [...look, describeInline(node.children)];
    })
    // an empty line is how an editor makes room, and the text reads the same without it
    .filter((block) => block[0] !== 'paragraph' || (block.at(-1) as unknown[]).length > 0);

/**
 * Whether a text survives being edited as Markdown. One with something `convertMarkdownToLexical`
 * cannot write, like a link to another page, a numbered list or underlined words, would lose it
 * with the next save.
 */
export const isEditableAsMarkdown = (
  editorState: SerializedEditorState | null | undefined,
): boolean =>
  JSON.stringify(describeBlocks(editorState)) ===
  JSON.stringify(describeBlocks(convertMarkdownToLexical(convertLexicalToMarkdown(editorState))));
