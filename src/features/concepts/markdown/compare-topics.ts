import { flowShape } from '@/features/concepts/markdown/flow';
import { blockText } from '@/features/concepts/markdown/place-text';
import type {
  ConceptBlock,
  ConceptCell,
  ConceptChange,
  ConceptFlowStep,
  ConceptInline,
  ConceptPicture,
  ConceptTopic,
} from '@/features/concepts/types';
import { diffArrays } from 'diff';

/*
Two states of a text as one, with what was taken out and put in marked where it stands. The history
shows it, so a change is read in the finished page and not in its Markdown.
*/

/** Two texts that share less than this part of their words are not the same one changed. */
const ALIKE = 0.3;

type Leaf = Extract<ConceptInline, { type: 'text' | 'code' | 'break' | 'reference' }>;
type Frame = Exclude<ConceptInline, Leaf>;

/** A word, a space or a sign, with the formatting around it. */
interface Token {
  leaf: Leaf;
  frames: Frame[];
  name: string;
}

const nameOf = (node: ConceptInline): string =>
  node.type === 'link' ? `link ${node.href}` : node.type;

const leafName = (leaf: Leaf): string => {
  if (leaf.type === 'reference') return JSON.stringify(leaf);
  // where a line is broken in the Markdown is nothing somebody sees
  return leaf.type === 'break' ? '' : leaf.value.replaceAll(/\s+/g, ' ');
};

const toTokens = (nodes: readonly ConceptInline[], frames: Frame[] = []): Token[] =>
  nodes.flatMap((node): Token[] => {
    if ('children' in node) return toTokens(node.children, [...frames, node]);
    const leaves: Leaf[] =
      node.type === 'text'
        ? (node.value.match(/[\p{L}\p{N}]+|\s+|[^\p{L}\p{N}\s]/gu) ?? []).map((value) => ({
            type: 'text',
            value,
          }))
        : [node];
    return leaves.map((leaf) => ({
      leaf,
      frames,
      name: JSON.stringify([...frames.map((frame) => nameOf(frame)), leaf.type, leafName(leaf)]),
    }));
  });

const toInline = (tokens: readonly Token[], depth = 0): ConceptInline[] => {
  const nodes: ConceptInline[] = [];
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token === undefined) break;
    const frame = token.frames[depth];
    if (frame === undefined) {
      const last = nodes.at(-1);
      if (token.leaf.type === 'text' && last?.type === 'text') last.value += token.leaf.value;
      else nodes.push({ ...token.leaf });
      index += 1;
      continue;
    }
    const start = index;
    while (tokens[index]?.frames[depth] === frame) index += 1;
    nodes.push({ ...frame, children: toInline(tokens.slice(start, index), depth + 1) });
  }
  return nodes;
};

const isSpace = ({ leaf }: Token): boolean => leaf.type === 'text' && leaf.value.trim() === '';

const marked = (change: ConceptChange, tokens: readonly Token[]): ConceptInline[] =>
  tokens.length === 0 ? [] : [{ type: change, children: toInline(tokens) }];

/** Running text with its changes, word by word. */
export const compareInline = (
  before: readonly ConceptInline[],
  after: readonly ConceptInline[],
): ConceptInline[] => {
  const changes = diffArrays(toTokens(before), toTokens(after), {
    comparator: (one, other) => one.name === other.name,
  });
  const nodes: ConceptInline[] = [];
  let [removed, added]: [Token[], Token[]] = [[], []];
  const flush = (): void => {
    nodes.push(...marked('removed', removed), ...marked('added', added));
    [removed, added] = [[], []];
  };
  for (const [index, change] of changes.entries()) {
    if (change.removed) removed.push(...change.value);
    else if (change.added) added.push(...change.value);
    else if (
      index > 0 &&
      index < changes.length - 1 &&
      change.value.every((token) => isSpace(token))
    ) {
      // a space between two changed words is read with them
      removed.push(...change.value);
      added.push(...change.value);
    } else {
      flush();
      nodes.push(...toInline(change.value));
    }
  }
  flush();
  return nodes;
};

const compareLine = (before: string, after: string): ConceptInline[] | undefined =>
  before === after
    ? undefined
    : compareInline([{ type: 'text', value: before }], [{ type: 'text', value: after }]);

/** What a block says, without where it is written and what a link to it is called. */
const contentOf = (value: unknown): string =>
  JSON.stringify(value, (key, content: unknown) =>
    ['source', 'titleSource', 'anchor'].includes(key) ? undefined : content,
  );

const wordsOf = (blocks: readonly ConceptBlock[]): string[] =>
  blocks.flatMap((block) => blockText(block).match(/[\p{L}\p{N}]+/gu) ?? []);

const isAlike = (before: readonly ConceptBlock[], after: readonly ConceptBlock[]): boolean => {
  const [one, other] = [wordsOf(before), wordsOf(after)];
  const left = new Map<string, number>();
  for (const word of one) left.set(word, (left.get(word) ?? 0) + 1);
  let shared = 0;
  for (const word of other) {
    const count = left.get(word) ?? 0;
    if (count === 0) continue;
    left.set(word, count - 1);
    shared += 1;
  }
  return shared >= ALIKE * Math.max(one.length, other.length);
};

/** One list of two: what stayed, what changed as `merge` puts it, and the rest as `mark` does. */
const mergeLists = <T>(
  before: readonly T[],
  after: readonly T[],
  merge: (one: T, other: T) => T | undefined,
  mark: (change: ConceptChange, entry: T) => T,
): T[] => {
  const merged: T[] = [];
  let [removed, added]: [T[], T[]] = [[], []];
  /** What was taken out, up to an index, and then what was put in in its place. */
  const flush = (end = removed.length): void => {
    merged.push(
      ...removed.slice(0, end).map((entry) => mark('removed', entry)),
      ...added.map((entry) => mark('added', entry)),
    );
    [removed, added] = [removed.slice(end), []];
  };
  const changes = diffArrays([...before], [...after], {
    comparator: (one, other) => contentOf(one) === contentOf(other),
  });
  for (const change of changes) {
    if (change.removed) {
      removed = change.value;
      continue;
    }
    if (change.added) {
      for (const entry of change.value) {
        const index = removed.findIndex((former) => merge(former, entry) !== undefined);
        const former = removed[index];
        const both = former === undefined ? undefined : merge(former, entry);
        if (both === undefined) {
          added.push(entry);
          continue;
        }
        flush(index);
        merged.push(both);
        removed = removed.slice(1);
      }
      flush();
      continue;
    }
    flush();
    merged.push(...change.value);
  }
  flush();
  return merged;
};

const mergeRow = (before: ConceptCell[], after: ConceptCell[]): ConceptCell[] | undefined =>
  before.length === after.length
    ? after.map((cell, index) => ({
        children: compareInline(before[index]?.children ?? [], cell.children),
      }))
    : undefined;

const mergeCell = <T extends ConceptCell>(before: ConceptCell | undefined, after: T): T => ({
  ...after,
  children: compareInline(before?.children ?? [], after.children),
});

/** A step of a flow that has the same shape as before. */
const mergeFlowStep = (
  before: ConceptFlowStep | undefined,
  after: ConceptFlowStep,
): ConceptFlowStep => {
  return {
    box: mergeCell(before?.box, after.box),
    answers: after.answers.map((answer, index) => ({
      ...answer,
      label: mergeCell(before?.answers[index]?.label, answer.label),
      box: mergeCell(before?.answers[index]?.box, answer.box),
    })),
    ...(after.next === undefined ? {} : { next: mergeCell(before?.next, after.next) }),
  };
};

const cellsAsBlocks = (cells: readonly ConceptCell[]): ConceptBlock[] =>
  cells.map(({ children }) => ({ type: 'paragraph', children }));

const mergePictures = (before: ConceptPicture[], after: ConceptPicture[]): ConceptPicture[] =>
  mergeLists(
    before,
    after,
    (one, other) => {
      if (one.key !== other.key) return;
      const captionChange = compareLine(one.caption, other.caption);
      return captionChange === undefined ? other : { ...other, captionChange };
    },
    (change, picture) => ({ ...picture, change }),
  );

const compareItems = (before: ConceptBlock[][], after: ConceptBlock[][]): ConceptBlock[][] =>
  mergeLists(
    before,
    after,
    (one, other) => (isAlike(one, other) ? compareBlocks(one, other) : undefined),
    (change, item) => item.map((block) => ({ ...block, change })),
  );

/** One block with its changes, or undefined when it is another block and not the same one changed. */
const mergeBlock = (before: ConceptBlock, after: ConceptBlock): ConceptBlock | undefined => {
  switch (after.type) {
    case 'paragraph':
    case 'heading': {
      return before.type === after.type && isAlike([before], [after])
        ? { ...after, children: compareInline(before.children, after.children) }
        : undefined;
    }
    case 'list': {
      return before.type === 'list' &&
        before.ordered === after.ordered &&
        isAlike([before], [after])
        ? { ...after, items: compareItems(before.items, after.items) }
        : undefined;
    }
    case 'table': {
      if (before.type !== 'table') return undefined;
      const header = mergeRow(before.header, after.header);
      if (header === undefined) return undefined;
      const rows = mergeLists(
        before.rows,
        after.rows,
        (one, other) =>
          isAlike(cellsAsBlocks(one), cellsAsBlocks(other)) ? mergeRow(one, other) : undefined,
        (change, row) => row.map((cell) => ({ children: [{ type: change, ...cell }] })),
      );
      return { ...after, header, rows };
    }
    case 'quote':
    case 'appTeam': {
      return before.type === after.type && isAlike([before], [after])
        ? { ...after, children: compareBlocks(before.children, after.children) }
        : undefined;
    }
    case 'pictures': {
      return before.type === 'pictures'
        ? { ...after, pictures: mergePictures(before.pictures, after.pictures) }
        : undefined;
    }
    case 'steps': {
      if (before.type !== 'steps' || before.picture.key !== after.picture.key) return undefined;
      const [picture = after.picture] = mergePictures([before.picture], [after.picture]);
      return {
        ...after,
        picture,
        intro: compareBlocks(before.intro, after.intro),
        steps: mergeLists(
          before.steps,
          after.steps,
          (one, other) =>
            contentOf(one.children) === contentOf(other.children) ||
            isAlike(one.children, other.children)
              ? { ...other, children: compareBlocks(one.children, other.children) }
              : undefined,
          (change, step) => ({
            // the numbers in the picture are those of the new state
            marks: change === 'removed' ? [] : step.marks,
            children: step.children.map((block) => ({ ...block, change })),
          }),
        ),
      };
    }
    case 'flow': {
      // with other boxes or arrows it is another diagram
      if (
        before.type !== 'flow' ||
        contentOf(flowShape(before.steps)) !== contentOf(flowShape(after.steps))
      ) {
        return undefined;
      }
      return {
        ...after,
        steps: after.steps.map((step, index) => mergeFlowStep(before.steps[index], step)),
      };
    }
    case 'question': {
      if (before.type !== 'question' || before.key !== after.key) return undefined;
      const titleChange = compareLine(before.title, after.title);
      return {
        ...after,
        ...(titleChange === undefined ? {} : { titleChange }),
        children: compareBlocks(before.children, after.children),
      };
    }
    case 'task': {
      return before.type === 'task' && before.key === after.key
        ? {
            ...after,
            title: compareInline(before.title, after.title),
            children: compareBlocks(before.children, after.children),
          }
        : undefined;
    }
    default: {
      return undefined;
    }
  }
};

/** The blocks of a text with their changes. */
export const compareBlocks = (
  before: readonly ConceptBlock[],
  after: readonly ConceptBlock[],
): ConceptBlock[] =>
  mergeLists(before, after, mergeBlock, (change, block) => ({ ...block, change }));

/** A topic with its changes. */
export const compareTopics = (before: ConceptTopic, after: ConceptTopic): ConceptTopic => {
  const titleChange = compareLine(before.title, after.title);
  return {
    ...after,
    ...(titleChange === undefined ? {} : { titleChange }),
    blocks: compareBlocks(before.blocks, after.blocks),
  };
};
