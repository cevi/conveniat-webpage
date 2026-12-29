import { claimHeadingAnchor } from '@/features/concepts/markdown/anchors';
import { isDecision } from '@/features/concepts/markdown/flow';
import { inlineToText } from '@/features/concepts/markdown/inline-text';
import type { ConceptProblem } from '@/features/concepts/markdown/problems';
import { conceptProblems } from '@/features/concepts/markdown/problems';
import type {
  ConceptBlock,
  ConceptCell,
  ConceptFlowAnswer,
  ConceptFlowBox,
  ConceptFlowStep,
  ConceptInline,
  ConceptMark,
  ConceptPicture,
  ConceptReference,
  ConceptSource,
  ConceptStep,
  ConceptTopic,
} from '@/features/concepts/types';
import type {
  BlockContent,
  DefinitionContent,
  Image,
  Nodes,
  PhrasingContent,
  RootContent,
} from 'mdast';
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
// a phone link holds a number and nothing else: codes like *21* forward the calls of whoever taps them
const ALLOWED_LINK = /^(?:https?:\/\/|mailto:|#|\/(?!\/)|tel:\+?\d{3,15}$)/i;

/** A source: "Quelle: Titel, Kapitel". The first comma ends the title. */
const REFERENCE = /^quelle:\s*([^,]*?)\s*(?:,\s*(.*))?$/i;
/** One without an address, which is plain text to Markdown, and an address Markdown did not take. */
const REFERENCE_IN_TEXT = /\[(quelle:[^[\]]*)\](?:\(([^()]*)\))?/gi;

const BLOCK_START = /^:::\s*([\p{L}\d_-]+)\s*(?:\{([^}]*)\})?\s*$/u;
const BLOCK_END = /^:::\s*$/;
const CODE_FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const MARK = /\{([\d.,\s]+)\}/g;

interface Segment {
  /** the name behind `:::`, undefined for the text between two blocks */
  block: string | undefined;
  attributes: string;
  /** where its first line is in the topic */
  offset: number;
  lines: string[];
}

type Report = (problem: ConceptProblem) => void;

/** Cuts a topic at its `:::` lines. A fence of code keeps whatever stands in it. */
const splitIntoSegments = (lines: readonly string[], offset: number, report: Report): Segment[] => {
  const text = (at: number): Segment => ({
    block: undefined,
    attributes: '',
    offset: at,
    lines: [],
  });
  const segments: Segment[] = [text(offset)];
  let fence: string | undefined;
  let next = offset;

  for (const line of lines) {
    next += line.length + 1;
    const current = segments.at(-1) ?? text(next);
    const mark = CODE_FENCE.exec(line)?.[1];
    if (fence !== undefined) {
      if (mark?.startsWith(fence) === true) fence = undefined;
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
      segments.push({
        block: start[1] ?? '',
        attributes: start[2] ?? '',
        offset: next,
        lines: [],
      });
    } else if (BLOCK_END.test(line) && current.block !== undefined) {
      segments.push(text(next));
    } else {
      current.lines.push(line);
    }
  }

  const last = segments.at(-1);
  if (last?.block !== undefined) report(conceptProblems.notClosed(last.block));
  return segments;
};

const withPictures = (block: ConceptBlock[], pictures: ConceptPicture[]): ConceptBlock[] =>
  pictures.length === 0 ? block : [...block, { type: 'pictures', pictures }];

const isBlank = (children: ConceptInline[]): boolean => inlineToText(children).trim() === '';

/** Reads Markdown that starts at `offset` of its topic. */
type ToBlocks = (markdown: string, offset: number) => ConceptBlock[];

/** The place of a node, or of what is written inside its marks, like a heading without its `##`. */
const placeOf = (
  offset: number,
  first: Nodes | undefined,
  last = first,
): ConceptSource | undefined => {
  const start = first?.position?.start.offset;
  const end = last?.position?.end.offset;
  return start === undefined || end === undefined
    ? undefined
    : { start: offset + start, end: offset + end };
};

/** Turns the Markdown inside one segment into our own blocks, which hold nothing we do not draw. */
const createConverter = (
  topicKey: string,
  report: Report,
): {
  toBlocks: ToBlocks;
} => {
  // where the Markdown that is being read starts in its topic
  let offset = 0;
  const anchors = new Set<string>();

  const pictureOf = ({ url, alt, position }: Image): ConceptPicture | undefined => {
    const key = url.startsWith(PICTURE_SCHEME) ? url.slice(PICTURE_SCHEME.length) : '';
    if (isConceptKey(key)) {
      // the caption ends where "](bild:key)" begins
      const start = (position?.start.offset ?? 0) + '!['.length;
      const end = (position?.end.offset ?? 0) - `](${url})`.length;
      return {
        key,
        caption: (alt ?? '').trim(),
        ...(end >= start ? { source: { start: offset + start, end: offset + end } } : {}),
      };
    }
    report(conceptProblems.badPicture(url));
    return undefined;
  };

  /** A source, or undefined without a title. A wrong address is left out, the source is not. */
  const referenceOf = (text: string, address = ''): ConceptReference | undefined => {
    const [, title = '', chapter = ''] = REFERENCE.exec(text.replaceAll(/\s+/g, ' ').trim()) ?? [];
    if (title === '') {
      report(conceptProblems.sourceWithoutTitle());
      return undefined;
    }
    const reference: ConceptReference = {
      type: 'reference',
      title,
      ...(chapter === '' ? {} : { chapter }),
    };
    // the editor starts a source with an empty address, which may stay empty
    if (address === '' || /^https:\/*$/i.test(address)) return reference;
    if (/^https:\/\/\S+$/i.test(address) && URL.canParse(address)) {
      return { ...reference, href: address };
    }
    report(
      conceptProblems.badSourceAddress(chapter === '' ? title : `${title}, ${chapter}`, address),
    );
    return reference;
  };

  /** Plain text with the sources in it that have no address. */
  const withReferences = (value: string): ConceptInline[] => {
    const nodes: ConceptInline[] = [];
    let end = 0;
    for (const { 0: whole, 1: text = '', 2: address, index } of value.matchAll(REFERENCE_IN_TEXT)) {
      const reference = referenceOf(text, address);
      if (reference === undefined) continue;
      if (index > end) nodes.push({ type: 'text', value: value.slice(end, index) });
      nodes.push(reference);
      end = index + whole.length;
    }
    if (end < value.length || nodes.length === 0) {
      nodes.push({ type: 'text', value: value.slice(end) });
    }
    return nodes;
  };

  /** The text of a paragraph; its pictures go to `pictures`, as they never stand inside a line. */
  const toInline = (nodes: PhrasingContent[], pictures: ConceptPicture[]): ConceptInline[] =>
    nodes.flatMap((node): ConceptInline[] => {
      switch (node.type) {
        case 'text': {
          return withReferences(node.value);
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
          const linked: ConceptPicture[] = [];
          const children = toInline(node.children, linked);
          const text = inlineToText(children).trim();
          const isAllowed = ALLOWED_LINK.test(node.url);
          pictures.push(
            ...linked.map((picture) => (isAllowed ? { ...picture, href: node.url } : picture)),
          );
          if (/^quelle:/i.test(text)) {
            const reference = referenceOf(text, node.url);
            return reference === undefined ? children : [reference];
          }
          if (!isAllowed) {
            report(conceptProblems.badLink(node.url));
            return children;
          }
          // the picture carries the link, no empty one stays in the text
          if (text === '' && linked.length > 0) return [];
          return [{ type: 'link', href: node.url, children }];
        }
        case 'image': {
          const picture = pictureOf(node);
          if (picture !== undefined) pictures.push(picture);
          return [];
        }
        case 'html': {
          report(conceptProblems.html());
          return [];
        }
        default: {
          return 'children' in node ? toInline(node.children, pictures) : [];
        }
      }
    });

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
        return withPictures(
          isBlank(children) ? [] : [{ type: 'paragraph', children, source: placeOf(offset, node) }],
          pictures,
        );
      }
      case 'heading': {
        const pictures: ConceptPicture[] = [];
        const children = toInline(node.children, pictures);
        return withPictures(
          isBlank(children)
            ? []
            : [
                {
                  type: 'heading',
                  level: node.depth <= 3 ? 3 : 4,
                  anchor: claimHeadingAnchor(topicKey, inlineToText(children), anchors),
                  children,
                  source: placeOf(offset, node.children[0], node.children.at(-1)),
                },
              ],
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
            source: placeOf(offset, node),
          },
        ];
      }
      case 'table': {
        const pictures: ConceptPicture[] = [];
        const [header, ...rows] = node.children.map((row) =>
          row.children.map((cell) => ({
            children: toInline(cell.children, pictures),
            source: placeOf(offset, cell.children[0], cell.children.at(-1)),
          })),
        );
        return withPictures(
          [{ type: 'table', header: header ?? [], rows, source: placeOf(offset, node) }],
          pictures,
        );
      }
      case 'blockquote': {
        return [{ type: 'quote', children: nested(node.children), source: placeOf(offset, node) }];
      }
      case 'code': {
        return [{ type: 'code', value: node.value, source: placeOf(offset, node) }];
      }
      case 'thematicBreak': {
        return [{ type: 'divider', source: placeOf(offset, node) }];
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
    toBlocks: (markdown, at): ConceptBlock[] => {
      offset = at;
      return fromMarkdown(markdown, {
        extensions: [gfmTable()],
        mdastExtensions: [gfmTableFromMarkdown()],
      }).children.flatMap((node) => toBlock(node, 0));
    },
  };
};

const parseMark = (numbers: string): ConceptMark | undefined => {
  const values = numbers.split(',').map((part) => (part.trim() === '' ? Number.NaN : Number(part)));
  const [x, y, width, height] = values;
  const isPercent = values.every((value) => value >= 0 && value <= 100);
  if (x === undefined || y === undefined || !isPercent) return undefined;
  if (values.length === 2) return { x, y };
  if (values.length !== 4 || width === undefined || height === undefined) return undefined;
  return { x, y, width, height };
};

/** How long the marks at the end of a step are, with the space before them. */
const marksLength = (children: readonly ConceptInline[]): number => {
  const last = children.at(-1);
  return last?.type === 'text'
    ? (/(?:\s*\{[\d.,\s]+\})+\s*$/.exec(last.value)?.[0].length ?? 0)
    : 0;
};

/** Takes the `{left,top,width,height}` marks out of a step's text. */
const takeMarks = (blocks: ConceptBlock[], report: Report): ConceptStep => {
  const marks: ConceptMark[] = [];
  const children = blocks.map((block): ConceptBlock => {
    if (block.type !== 'paragraph') return block;
    // the marks behind the text are not a part of what can be changed on the page
    const { source } = block;
    const length = marksLength(block.children);
    return {
      ...block,
      ...(source === undefined ? {} : { source: { ...source, end: source.end - length } }),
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

const ACCENT = 'betont';
/** What stands behind the text of a box: that it is accented, or which step it leads back to. */
const FLOW_MARK = /\s*\{(?:(betont)|zurück (\d+))\}\s*$/u;

/** Takes the `{betont}` and `{zurück 4}` out of the end of a box. */
const takeFlowMarks = (cell: ConceptCell): { box: ConceptFlowBox; back?: number } => {
  let { children, source } = cell;
  const marks: { isAccent?: boolean; back?: number } = {};
  for (;;) {
    const last = children.at(-1);
    const match = last?.type === 'text' ? FLOW_MARK.exec(last.value) : null;
    if (last?.type !== 'text' || match === null) break;
    if (match[1] === ACCENT) marks.isAccent = true;
    else marks.back = Number(match[2]) - 1;
    const value = last.value.slice(0, match.index);
    children = [...children.slice(0, -1), ...(value === '' ? [] : [{ ...last, value }])];
    if (source !== undefined) source = { ...source, end: source.end - match[0].length };
  }
  const { back, ...accent } = marks;
  return { box: { children, source, ...accent }, ...(back === undefined ? {} : { back }) };
};

/** An answer: "Ja: Was dann geschieht" has a box of its own, "Nein" leads on to the next step. */
const parseFlowAnswer = (
  item: readonly ConceptBlock[],
): ConceptFlowAnswer | { next: ConceptCell } | undefined => {
  const [text] = item;
  if (text?.type !== 'paragraph' || item.length > 1) return undefined;
  const [first, ...others] = text.children;
  const [, name = '', colon, rest = ''] =
    first?.type === 'text' ? (/^([^:]+)(:\s*)?([\s\S]*)$/.exec(first.value) ?? []) : [];
  if (first?.type !== 'text' || name.trim() === '') return undefined;

  const { source } = text;
  const label: ConceptCell = {
    children: [{ ...first, value: name.trim() }],
    source: source && { start: source.start, end: source.start + name.trimEnd().length },
  };
  if (colon === undefined) return others.length === 0 ? { next: label } : undefined;
  const { box, back } = takeFlowMarks({
    children: [...(rest === '' ? [] : [{ ...first, value: rest }]), ...others],
    source: source && { ...source, start: source.start + name.length + colon.length },
  });
  if (isBlank(box.children)) return undefined;
  return { label, box, ...(back === undefined ? {} : { back }) };
};

/** The steps of a flow, or undefined when its list has another shape. */
const parseFlow = (
  content: readonly ConceptBlock[],
  report: Report,
): ConceptFlowStep[] | undefined => {
  const [list] = content;
  if (list?.type !== 'list' || !list.ordered || content.length > 1 || list.items.length < 2) {
    return undefined;
  }
  const steps: ConceptFlowStep[] = [];
  for (const [index, [text, answerList, ...others]] of list.items.entries()) {
    if (text?.type !== 'paragraph' || others.length > 0) return undefined;
    if (answerList !== undefined && answerList.type !== 'list') return undefined;
    const { box, back } = takeFlowMarks({ children: text.children, source: text.source });
    if (isBlank(box.children)) return undefined;
    if (back !== undefined) report(conceptProblems.flowBack(back + 1));

    const step: ConceptFlowStep = { box, answers: [] };
    for (const item of answerList?.items ?? []) {
      const answer = parseFlowAnswer(item);
      if (answer === undefined) return undefined;
      if ('label' in answer) step.answers.push(answer);
      else if (step.next === undefined) step.next = answer.next;
      else return undefined;
    }
    const leadsOn = answerList !== undefined && index < list.items.length - 1;
    if (leadsOn !== (step.next !== undefined)) return undefined;
    if (answerList !== undefined && !isDecision(step)) return undefined;
    steps.push(step);
  }
  return steps.map((step, index) => ({
    ...step,
    answers: step.answers.map(({ back, ...answer }) => {
      if (back === undefined) return answer;
      const target = steps[back];
      if (back < index && target !== undefined && !isDecision(target)) return { ...answer, back };
      report(conceptProblems.flowBack(back + 1));
      return answer;
    }),
  }));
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
): {
  title: ConceptInline[];
  titleSource?: ConceptSource | undefined;
  children: ConceptBlock[];
} => {
  const [first, ...children] = blocks;
  if (first?.type === 'heading' || first?.type === 'paragraph') {
    return { title: first.children, titleSource: first.source, children };
  }
  return { title: [], children: blocks };
};

const buildBlock = (
  { block, attributes, offset, lines }: Segment,
  toBlocks: ToBlocks,
  report: Report,
): ConceptBlock[] => {
  const content = toBlocks(lines.join('\n'), offset);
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
      const { title, titleSource, children } = splitTitle(content);
      const text = inlineToText(title).trim();
      if (text === '') report(conceptProblems.noText(block));
      return [
        {
          type: 'question',
          key,
          archived,
          title: text,
          titleSource,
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
      const { title, titleSource, children } = splitTitle(content);
      if (inlineToText(title).trim() === '') report(conceptProblems.noText(block));
      return [{ type: 'task', key, archived, title, titleSource, children }];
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
    case 'ablauf': {
      const steps = parseFlow(content, report);
      if (steps !== undefined) return [{ type: 'flow', steps }];
      report(conceptProblems.flowShape());
      return content;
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

const TITLE = /^(\s*##(?!#)\s+)(.+?)\s*#*\s*$/;

/** The text of a topic as every place in it counts, with one kind of line break. */
export const normalizeMarkdown = (markdown: string): string => markdown.replaceAll(/\r\n?/g, '\n');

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

  const lines = normalizeMarkdown(markdown).slice(0, MAX_TOPIC_LENGTH).split('\n');
  const first = lines.findIndex((line) => line.trim() !== '');
  const [, marks = '', heading] = TITLE.exec(lines[first] ?? '') ?? [];
  const lineStart = lines.slice(0, Math.max(0, first)).join('\n').length + (first > 0 ? 1 : 0);
  if (heading === undefined) report(conceptProblems.noTitle(key));
  const [body, bodyStart] =
    heading === undefined
      ? [lines, 0]
      : [lines.slice(first + 1), lineStart + (lines[first] ?? '').length + 1];
  const titleStart = lineStart + marks.length;

  const { toBlocks } = createConverter(key, report);
  const readTitle = (text: string): string => {
    const plain = toBlocks(text, titleStart)
      .flatMap((block) => ('children' in block && block.type === 'paragraph' ? [block] : []))
      .map((block) => inlineToText(block.children))
      .join(' ');
    return plain === '' ? text : plain;
  };
  const title = heading === undefined ? key : readTitle(heading);

  const blocks = splitIntoSegments(body, bodyStart, report).flatMap((segment) =>
    buildBlock(segment, toBlocks, report),
  );
  const titleSource =
    heading === undefined ? undefined : { start: titleStart, end: titleStart + heading.length };
  return { topic: { key, title, titleSource, blocks }, problems };
};

/** Cuts a question or a task with its `:::` lines out of the Markdown of a topic. */
export const cutBlock = (
  markdown: string,
  name: 'frage' | 'aufgabe',
  key: string,
): { block: string; rest: string } | undefined => {
  const lines = normalizeMarkdown(markdown).split('\n');
  const start = lines.findIndex((line) => {
    const [, block, attributes = ''] = BLOCK_START.exec(line) ?? [];
    return block === name && parseAttributes(attributes).key === key;
  });
  const end = lines.findIndex((line, index) => index > start && BLOCK_END.test(line));
  if (start === -1 || end === -1) return undefined;
  return {
    block: lines.slice(start, end + 1).join('\n'),
    rest: [...lines.slice(0, start), ...lines.slice(end + 1)].join('\n'),
  };
};

/** Takes a question off the page and keeps it in the text, and with it its answers. */
export const archiveBlock = (block: string): string =>
  block.replace(/^([^\n]*?)(\s+archiviert)?\s*\}/, '$1 archiviert}');
