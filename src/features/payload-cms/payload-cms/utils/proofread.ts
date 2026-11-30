/**
 * What the proofreading in the publish dialog exchanges between the `/proofread` endpoint and
 * the admin panel, and the text helpers both sides share. Nothing here may import server code:
 * the dialog applies a suggestion with the same functions the endpoint used to decide that it
 * can be applied.
 */

export const PROOFREAD_CATEGORIES = ['spelling', 'grammar', 'glossary', 'style'] as const;

export type ProofreadCategory = (typeof PROOFREAD_CATEGORIES)[number];

export type ProofreadFieldType = 'text' | 'textarea' | 'richText';

/** One problem Gemini found in the text of a field. */
export interface ProofreadFinding {
  id: string;
  /** The form path of the field, like `content.2.richText`. */
  path: string;
  fieldType: ProofreadFieldType;
  fieldLabel: string;
  category: ProofreadCategory;
  original: string;
  suggestion: string;
  explanation: string;
  /** A few characters around `original`, so the editor recognises the place. */
  before: string;
  after: string;
  /** Whether `original` occurs exactly once in the field, so a click can replace it. */
  applicable: boolean;
}

export type ProofreadResponse =
  /** The deployment has no Gemini key. */
  | { status: 'disabled' }
  /** `truncated`: the text was longer than one check takes, and its end stays unchecked. */
  | { status: 'done'; findings: ProofreadFinding[]; truncated: boolean };

interface LexicalNode {
  type?: unknown;
  text?: unknown;
  children?: unknown;
  [key: string]: unknown;
}

const isNode = (value: unknown): value is LexicalNode =>
  typeof value === 'object' && value !== null;

const childrenOf = (node: LexicalNode): LexicalNode[] =>
  Array.isArray(node.children) ? node.children.filter((child) => isNode(child)) : [];

const rootOf = (state: unknown): LexicalNode | undefined =>
  isNode(state) && isNode(state['root']) ? state['root'] : undefined;

/** How often `needle` occurs in `haystack`, without overlaps. */
export const countOccurrences = (haystack: string, needle: string): number => {
  if (needle === '') return 0;
  return haystack.split(needle).length - 1;
};

const INLINE_TYPES = new Set(['text', 'linebreak', 'tab', 'link', 'autolink']);

const textNodes = (node: LexicalNode): LexicalNode[] =>
  node.type === 'text' && typeof node.text === 'string'
    ? [node]
    : childrenOf(node).flatMap((child) => textNodes(child));

const plainText = (node: LexicalNode): string => {
  if (node.type === 'text' && typeof node.text === 'string') return node.text;
  if (node.type === 'linebreak') return '\n';
  if (node.type === 'tab') return '\t';
  return childrenOf(node)
    .map((child) => plainText(child))
    .join('');
};

/**
 * The text of a Lexical editor state, one line per paragraph, heading or list item. Nodes
 * without text, like images and embedded blocks, are left out.
 */
export const lexicalPlainText = (state: unknown): string => {
  const root = rootOf(state);
  if (root === undefined) return '';
  const lines: string[] = [];
  const collect = (node: LexicalNode): void => {
    // a paragraph holds only text and links; a list or a quote holds further blocks
    const children = childrenOf(node);
    if (children.some((child) => !INLINE_TYPES.has(String(child.type)))) {
      for (const child of children) collect(child);
      return;
    }
    const line = plainText(node);
    if (line.trim() !== '') lines.push(line);
  };
  collect(root);
  return lines.join('\n');
};

/** Replaces `original` in `text` when it occurs exactly once, otherwise returns undefined. */
export const replaceUniqueInText = (
  text: string,
  original: string,
  suggestion: string,
): string | undefined =>
  countOccurrences(text, original) === 1 ? text.replace(original, () => suggestion) : undefined;

/**
 * Replaces `original` in a Lexical editor state when it occurs exactly once, inside a single
 * text node, so its formatting stays as it was. Returns a new state, or undefined when the
 * place is not unique or spans differently formatted text.
 */
export const replaceUniqueInLexical = (
  state: unknown,
  original: string,
  suggestion: string,
): unknown => {
  const root = rootOf(state);
  if (root === undefined || countOccurrences(lexicalPlainText(state), original) !== 1) {
    return undefined;
  }
  const copy = structuredClone(state) as { root: LexicalNode };
  const target = textNodes(copy.root).find(
    (node) => countOccurrences(node.text as string, original) === 1,
  );
  if (target === undefined) return undefined;
  target.text = (target.text as string).replace(original, () => suggestion);
  return copy;
};

/** The value of a field with a finding fixed, or undefined when its place is not unique. */
const replaceIn = (value: unknown, finding: ProofreadFinding): unknown => {
  const { fieldType, original, suggestion } = finding;
  if (fieldType === 'richText') return replaceUniqueInLexical(value, original, suggestion);
  return typeof value === 'string' ? replaceUniqueInText(value, original, suggestion) : undefined;
};

/** Fixes the findings of a field one after the other, leaving out those it cannot place. */
export const applyFindings = (
  value: unknown,
  findings: ProofreadFinding[],
): { value: unknown; applied: ProofreadFinding[] } => {
  const applied: ProofreadFinding[] = [];
  let current = value;
  for (const finding of findings) {
    const next = replaceIn(current, finding);
    if (next === undefined) continue;
    current = next;
    applied.push(finding);
  }
  return { value: current, applied };
};

const textOf = (value: unknown): string =>
  typeof value === 'string' ? value : lexicalPlainText(value);

/**
 * Makes in `current` the text changes that lead from `from` to `to`, two states that differ only
 * in their texts. Everything else of `current` stays, such as formatting added since. Undefined
 * when a text to change is no longer where it was.
 */
const transferTexts = (from: LexicalNode, to: LexicalNode, current: unknown): unknown => {
  if (JSON.stringify(from) === JSON.stringify(to)) return current;
  if (!isNode(current)) return undefined;
  if (from.type === 'text') {
    return current.type === 'text' && current.text === from.text
      ? { ...current, text: to.text }
      : undefined;
  }
  const targets = childrenOf(to);
  const children = Array.isArray(current.children) ? [...(current.children as unknown[])] : [];
  for (const [index, child] of childrenOf(from).entries()) {
    const transferred = transferTexts(child, targets[index] ?? child, children[index]);
    if (transferred === undefined) return undefined;
    children[index] = transferred;
  }
  return { ...current, children };
};

/**
 * The value of a field without the fixes in `undone`, or undefined when it cannot tell: the text
 * changed otherwise since the check, or a fix that stays builds on one that goes. It starts over
 * from the checked value, because the suggestion may stand in the text several times, or be empty.
 */
export const undoFindings = (
  { checked, current }: { checked: unknown; current: unknown },
  /** Every fix applied to the field, in the order of applying. */
  applied: ProofreadFinding[],
  undone: ProofreadFinding[],
): unknown => {
  const before = applyFindings(checked, applied).value;
  if (textOf(before) !== textOf(current)) return undefined;
  const staying = applied.filter((finding) => !undone.includes(finding));
  const after = applyFindings(checked, staying);
  if (after.applied.length < staying.length) return undefined;

  const from = rootOf(before);
  const to = rootOf(after.value);
  if (from === undefined || to === undefined || !isNode(current)) return after.value;
  const root = transferTexts(from, to, rootOf(current));
  return root === undefined ? undefined : { ...current, root };
};

/** A stretch of a field's text: plain text, or the place of a finding. */
export type ProofreadPiece = string | ProofreadFinding;

/** One field with findings, its text cut into excerpts around them, at most a paragraph each. */
export interface ProofreadField {
  path: string;
  label: string;
  /** The value that was checked. */
  value: unknown;
  excerpts: ProofreadPiece[][];
}

/** Longer stretches without a finding are cut, so a long page stays readable in the dialog. */
const EXCERPT_CONTEXT = 80;

/** The rest of the paragraph after a finding, shortened when it is long. */
const head = (text: string): string => {
  const line = text.split('\n', 1)[0] ?? '';
  if (line.length <= EXCERPT_CONTEXT) return line;
  return `${line.slice(0, EXCERPT_CONTEXT).replace(/\S*$/, '')}…`;
};

/** The start of the paragraph before a finding, shortened when it is long. */
const tail = (text: string): string => {
  const line = text.slice(text.lastIndexOf('\n') + 1);
  if (line.length <= EXCERPT_CONTEXT) return line;
  return `…${line.slice(-EXCERPT_CONTEXT).replace(/^\S*/, '')}`;
};

/** Where a finding stands in the text of its field, or -1 when the text changed since. */
const positionOf = (text: string, { before, original, after }: ProofreadFinding): number => {
  const position = text.indexOf(before + original + after);
  return position === -1 ? -1 : position + before.length;
};

const excerptsOf = (text: string, findings: ProofreadFinding[]): ProofreadPiece[][] => {
  const excerpts: ProofreadPiece[][] = [];
  const apart: ProofreadPiece[][] = [];
  let current: ProofreadPiece[] = [];
  let end = 0;
  const placed = findings
    .map((finding) => ({ finding, position: positionOf(text, finding) }))
    .toSorted((a, b) => a.position - b.position);

  for (const { finding, position } of placed) {
    // a place that is gone, or lies within another finding, gets an excerpt of its own
    if (position < end) {
      apart.push([`…${finding.before}`, finding, `${finding.after}…`]);
      continue;
    }
    const between = text.slice(end, position);
    if (current.length === 0) {
      current.push(tail(between));
    } else if (between.length > 2 * EXCERPT_CONTEXT || between.includes('\n')) {
      excerpts.push([...current, head(between)]);
      current = [tail(between)];
    } else {
      current.push(between);
    }
    current.push(finding);
    end = position + finding.original.length;
  }
  if (current.length > 0) excerpts.push([...current, head(text.slice(end))]);
  return [...excerpts, ...apart].map((pieces) => pieces.filter((piece) => piece !== ''));
};

/** The findings of each field, by its path. By hand: an editor's browser may lack `Map.groupBy`. */
export const findingsByPath = (findings: ProofreadFinding[]): Map<string, ProofreadFinding[]> => {
  const byPath = new Map<string, ProofreadFinding[]>();
  for (const finding of findings) {
    byPath.set(finding.path, [...(byPath.get(finding.path) ?? []), finding]);
  }
  return byPath;
};

/** Places the findings in the text of their fields, in the order the check reported the fields. */
export const groupFindingsByField = (
  findings: ProofreadFinding[],
  valueOf: (path: string) => unknown,
): ProofreadField[] =>
  [...findingsByPath(findings)].map(([path, ofField]) => {
    const value = valueOf(path);
    return {
      path,
      label: ofField[0]?.fieldLabel ?? '',
      value,
      excerpts: excerptsOf(textOf(value), ofField),
    };
  });
