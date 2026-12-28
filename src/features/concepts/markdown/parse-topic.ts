import { inlineToText } from '@/features/concepts/markdown/inline-text';
import type { ConceptProblem } from '@/features/concepts/markdown/problems';
import { conceptProblems } from '@/features/concepts/markdown/problems';
import type {
  ConceptBlock,
  ConceptInline,
  ConceptMark,
  ConceptPicture,
  ConceptStep,
  ConceptTopic,
} from '@/features/concepts/types';
import type { BlockContent, DefinitionContent, PhrasingContent, RootContent } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTable } from 'micromark-extension-gfm-table';

/** Longer than any topic somebody reads, and short enough to parse on every request. */
export const MAX_TOPIC_LENGTH = 40_000;

/** Quotes and lists inside each other beyond this are shown as plain text. */
const MAX_DEPTH = 8;

const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_KEY_LENGTH = 60;

/** Whether a name can stand for a topic, a question, a task or a picture. */
export const isConceptKey = (key: string): boolean => key.length <= MAX_KEY_LENGTH && KEY.test(key);

const PICTURE_SCHEME = 'bild:';
const ALLOWED_LINK = /^(?:https?:\/\/|mailto:|#|\/(?!\/))/i;

const BLOCK_START = /^:::\s*([\p{L}\d_-]+)\s*(?:\{([^}]*)\})?\s*$/u;
const BLOCK_END = /^:::\s*$/;
const CODE_FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const MARK = /\{([\d.,\s]+)\}/g;

interface Segment {
  /** the name behind `:::`, undefined for the text between two blocks */
  block: string | undefined;
  attributes: string;
  lines: string[];
}

type Report = (problem: ConceptProblem) => void;

/** Cuts a topic at its `:::` lines. A fence of code keeps whatever stands in it. */
const splitIntoSegments = (markdown: string, report: Report): Segment[] => {
  const text = (): Segment => ({ block: undefined, attributes: '', lines: [] });
  const segments: Segment[] = [text()];
  let fence: string | undefined;

  for (const line of markdown.split(/\r\n|\r|\n/)) {
    const current = segments.at(-1) ?? text();
    const mark = CODE_FENCE.exec(line)?.[1];
    if (fence !== undefined) {
      if (mark !== undefined && mark.startsWith(fence)) fence = undefined;
      current.lines.push(line);
      continue;
    }
    if (mark !== undefined) {
      fence = mark;
      current.lines.push(line);
      continue;
    }

    const start = BLOCK_START.exec(line);
    if (start !== null) {
      if (current.block !== undefined) report(conceptProblems.notClosed(current.block));
      segments.push({ block: start[1] ?? '', attributes: start[2] ?? '', lines: [] });
    } else if (BLOCK_END.test(line) && current.block !== undefined) {
      segments.push(text());
    } else {
      current.lines.push(line);
    }
  }

  const last = segments.at(-1);
  if (last?.block !== undefined) report(conceptProblems.notClosed(last.block));
  return segments;
};

/** Turns the Markdown inside one segment into our own blocks, which hold nothing we do not draw. */
const createConverter = (
  report: Report,
): {
  toBlocks: (markdown: string) => ConceptBlock[];
} => {
  const pictureOf = (source: string, alt: string): ConceptPicture | undefined => {
    const key = source.startsWith(PICTURE_SCHEME) ? source.slice(PICTURE_SCHEME.length) : '';
    if (isConceptKey(key)) return { key, caption: alt.trim() };
    report(conceptProblems.badPicture(source));
    return undefined;
  };

  /** The text of a paragraph; its pictures go to `pictures`, as they never stand inside a line. */
  const toInline = (nodes: PhrasingContent[], pictures: ConceptPicture[]): ConceptInline[] =>
    nodes.flatMap((node): ConceptInline[] => {
      switch (node.type) {
        case 'text': {
          return [{ type: 'text', value: node.value }];
        }
        case 'inlineCode': {
          return [{ type: 'code', value: node.value }];
        }
        case 'break': {
          return [{ type: 'break' }];
        }
        case 'strong':
        case 'emphasis': {
          return [{ type: node.type, children: toInline(node.children, pictures) }];
        }
        case 'link': {
          const children = toInline(node.children, pictures);
          if (ALLOWED_LINK.test(node.url)) return [{ type: 'link', href: node.url, children }];
          report(conceptProblems.badLink(node.url));
          return children;
        }
        case 'image': {
          const picture = pictureOf(node.url, node.alt ?? '');
          if (picture !== undefined) pictures.push(picture);
          return [];
        }
        case 'html': {
          report(conceptProblems.html());
          return [];
        }
        default: {
          return 'children' in node ? toInline(node.children as PhrasingContent[], pictures) : [];
        }
      }
    });

  const withPictures = (block: ConceptBlock[], pictures: ConceptPicture[]): ConceptBlock[] =>
    pictures.length === 0 ? block : [...block, { type: 'pictures', pictures }];

  const isBlank = (children: ConceptInline[]): boolean => inlineToText(children).trim() === '';

  const toBlock = (node: RootContent, depth: number): ConceptBlock[] => {
    const nested = (
      children: (BlockContent | DefinitionContent | RootContent)[],
    ): ConceptBlock[] => {
      if (depth >= MAX_DEPTH) return [];
      return children.flatMap((child) => toBlock(child, depth + 1));
    };
    switch (node.type) {
      case 'paragraph': {
        const pictures: ConceptPicture[] = [];
        const children = toInline(node.children, pictures);
        return withPictures(isBlank(children) ? [] : [{ type: 'paragraph', children }], pictures);
      }
      case 'heading': {
        const pictures: ConceptPicture[] = [];
        const children = toInline(node.children, pictures);
        return withPictures(
          isBlank(children) ? [] : [{ type: 'heading', level: node.depth <= 3 ? 3 : 4, children }],
          pictures,
        );
      }
      case 'list': {
        return [
          {
            type: 'list',
            ordered: node.ordered === true,
            start: node.start ?? 1,
            items: node.children.map((item) => nested(item.children)),
          },
        ];
      }
      case 'table': {
        const pictures: ConceptPicture[] = [];
        const [header, ...rows] = node.children.map((row) =>
          row.children.map((cell) => toInline(cell.children, pictures)),
        );
        return withPictures([{ type: 'table', header: header ?? [], rows }], pictures);
      }
      case 'blockquote': {
        return [{ type: 'quote', children: nested(node.children) }];
      }
      case 'code': {
        return [{ type: 'code', value: node.value }];
      }
      case 'thematicBreak': {
        return [{ type: 'divider' }];
      }
      case 'html': {
        report(conceptProblems.html());
        return [];
      }
      default: {
        return [];
      }
    }
  };

  return {
    toBlocks: (markdown) =>
      fromMarkdown(markdown, {
        extensions: [gfmTable()],
        mdastExtensions: [gfmTableFromMarkdown()],
      }).children.flatMap((node) => toBlock(node, 0)),
  };
};

const parseMark = (numbers: string): ConceptMark | undefined => {
  const values = numbers.split(',').map((part) => (part.trim() === '' ? NaN : Number(part)));
  const [x, y, width, height] = values;
  const isPercent = values.every((value) => value >= 0 && value <= 100);
  if (x === undefined || y === undefined || !isPercent) return undefined;
  if (values.length === 2) return { x, y };
  if (values.length !== 4 || width === undefined || height === undefined) return undefined;
  return { x, y, width, height };
};

/** Takes the `{left,top,width,height}` marks out of a step's text. */
const takeMarks = (blocks: ConceptBlock[], report: Report): ConceptStep => {
  const marks: ConceptMark[] = [];
  const children = blocks.map((block): ConceptBlock => {
    if (block.type !== 'paragraph') return block;
    return {
      ...block,
      children: block.children.map((node) => {
        if (node.type !== 'text') return node;
        const value = node.value.replaceAll(MARK, (whole, numbers: string) => {
          const mark = parseMark(numbers);
          if (mark === undefined) report(conceptProblems.badMark(whole));
          else marks.push(mark);
          return '';
        });
        return { ...node, value: value === node.value ? value : value.trimEnd() };
      }),
    };
  });
  return { children, marks };
};

interface BlockAttributes {
  key: string | undefined;
  archived: boolean;
  fixedNumber: number | undefined;
}

const parseAttributes = (attributes: string): BlockAttributes => {
  const parts = attributes.split(/\s+/).filter((part) => part !== '');
  const key = parts.find((part) => part.startsWith('#'))?.slice(1);
  const number = Number(
    /^nr=(\d{1,3})$/.exec(parts.find((part) => part.startsWith('nr=')) ?? '')?.[1],
  );
  return {
    key: key !== undefined && isConceptKey(key) ? key : undefined,
    archived: parts.includes('archiviert'),
    fixedNumber: Number.isInteger(number) && number > 0 ? number : undefined,
  };
};

/** The first heading or paragraph names a question or a task, the rest is what belongs to it. */
const splitTitle = (
  blocks: ConceptBlock[],
): { title: ConceptInline[]; children: ConceptBlock[] } => {
  const [first, ...children] = blocks;
  if (first?.type === 'heading' || first?.type === 'paragraph') {
    return { title: first.children, children };
  }
  return { title: [], children: blocks };
};

const buildBlock = (
  { block, attributes, lines }: Segment,
  toBlocks: (markdown: string) => ConceptBlock[],
  report: Report,
): ConceptBlock[] => {
  const content = toBlocks(lines.join('\n'));
  if (block === undefined) return content;

  const { key, archived, fixedNumber } = parseAttributes(attributes);
  switch (block) {
    case 'bilder': {
      const pictures = content.flatMap((entry) =>
        entry.type === 'pictures' ? entry.pictures : [],
      );
      const rest = content.filter((entry) => entry.type !== 'pictures');
      if (rest.length > 0) report(conceptProblems.onlyPictures());
      else if (pictures.length === 0) report(conceptProblems.noText(block));
      return [...(pictures.length === 0 ? [] : [{ type: 'pictures' as const, pictures }]), ...rest];
    }
    case 'frage': {
      if (key === undefined) {
        report(conceptProblems.noKey(block));
        return content;
      }
      const { title, children } = splitTitle(content);
      const text = inlineToText(title).trim();
      if (text === '') report(conceptProblems.noText(block));
      return [
        {
          type: 'question',
          key,
          archived,
          title: text,
          children,
          ...(fixedNumber === undefined ? {} : { fixedNumber }),
        },
      ];
    }
    case 'aufgabe': {
      if (key === undefined) {
        report(conceptProblems.noKey(block));
        return content;
      }
      const { title, children } = splitTitle(content);
      if (inlineToText(title).trim() === '') report(conceptProblems.noText(block));
      return [{ type: 'task', key, archived, title, children }];
    }
    case 'schritte': {
      const pictures = content.flatMap((entry) =>
        entry.type === 'pictures' ? entry.pictures : [],
      );
      const rest = content.filter((entry) => entry.type !== 'pictures');
      const list = rest.find((entry) => entry.type === 'list' && entry.ordered);
      const [picture] = pictures;
      if (picture === undefined || pictures.length > 1 || list?.type !== 'list') {
        report(conceptProblems.stepsShape());
        return content;
      }
      return [
        {
          type: 'steps',
          picture,
          intro: rest.filter((entry) => entry !== list),
          steps: list.items.map((item) => takeMarks(item, report)),
        },
      ];
    }
    case 'uns': {
      if (content.length === 0) report(conceptProblems.noText(block));
      return content.length === 0 ? [] : [{ type: 'appTeam', children: content }];
    }
    default: {
      report(conceptProblems.unknownBlock(block));
      return content;
    }
  }
};

const TITLE = /^\s*##(?!#)\s+(.+?)\s*#*\s*$/;

/**
 * Reads the Markdown of one topic. It never throws: a draft may hold anything, so whatever is not
 * understood is shown as plain text or left out, and named in `problems`.
 */
export const parseTopic = (
  key: string,
  markdown: string,
): { topic: ConceptTopic; problems: ConceptProblem[] } => {
  const problems: ConceptProblem[] = [];
  const report: Report = (problem) => problems.push(problem);
  if (markdown.length > MAX_TOPIC_LENGTH) report(conceptProblems.tooLong(key));

  const lines = markdown.slice(0, MAX_TOPIC_LENGTH).split(/\r\n|\r|\n/);
  const first = lines.findIndex((line) => line.trim() !== '');
  const heading = TITLE.exec(lines[first] ?? '')?.[1];
  if (heading === undefined) report(conceptProblems.noTitle(key));
  const body = heading === undefined ? lines : lines.slice(first + 1);

  const { toBlocks } = createConverter(report);
  const title =
    heading === undefined
      ? key
      : toBlocks(heading)
          .flatMap((block) => ('children' in block && block.type === 'paragraph' ? [block] : []))
          .map((block) => inlineToText(block.children))
          .join(' ') || heading;

  const blocks = splitIntoSegments(body.join('\n'), report).flatMap((segment) =>
    buildBlock(segment, toBlocks, report),
  );
  return { topic: { key, title, blocks }, problems };
};
