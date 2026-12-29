import { MAX_QUOTE_LENGTH } from '@/features/concepts/constants';
import type { DraftPassage } from '@/features/concepts/utils/draft-store';
import type { PassageQuote } from '@/features/concepts/utils/passage';
import { CONTEXT_LENGTH, findPassage, withoutSpaces } from '@/features/concepts/utils/passage';

/*
The text of the concept as it stands on the page. An element with `data-place` holds one topic or
the tasks. What the page itself says in there, like "Frage 2, offen", is not part of the text and
carries `data-label`.
*/

const NOT_CONCEPT = 'button, summary, aside, [aria-hidden="true"], [role="alert"], [data-label]';
const LINE = 'p, li, th, td, h2, h3, h4, figcaption, pre';

const textNodesIn = (scope: Element): Text[] => {
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode() !== null) {
    const node = walker.currentNode as Text;
    if (node.parentElement?.closest(NOT_CONCEPT) === null) nodes.push(node);
  }
  return nodes;
};

const scopeOf = (place: string): Element | null =>
  document.querySelector(`[data-place="${CSS.escape(place)}"]`);

/** The place somebody marked, or undefined when they marked something else than the concept. */
export const passageOf = (range: Range): DraftPassage | undefined => {
  const { startContainer, endContainer, startOffset, endOffset } = range;
  const start = startContainer instanceof Element ? startContainer : startContainer.parentElement;
  const scope = start?.closest('[data-place]');
  const place = scope?.getAttribute('data-place') ?? '';
  if (scope === null || scope === undefined || place === '') return;

  let [before, quote] = ['', ''];
  let line: Element | null | undefined;
  for (const node of textNodesIn(scope)) {
    const isMarked = range.intersectsNode(node);
    const from = node === startContainer ? startOffset : 0;
    const to = node === endContainer ? endOffset : node.data.length;
    if (quote === '') before += isMarked ? node.data.slice(0, from) : node.data;
    if (!isMarked) {
      if (quote !== '') break;
      continue;
    }
    const nodeLine = node.parentElement?.closest(LINE);
    const isNewLine = nodeLine !== line || node.previousSibling?.nodeName === 'BR';
    quote += `${isNewLine ? ' ' : ''}${node.data.slice(from, to)}`;
    line = nodeLine;
  }
  quote = quote.replaceAll(/\s+/gu, ' ').trim().slice(0, MAX_QUOTE_LENGTH).trim();
  if (quote === '') return;
  return { place, quote, before: withoutSpaces(before).slice(-CONTEXT_LENGTH) };
};

/**
 * The text a click on a part of a flow marks: a box itself, and an arrow with its label and the box
 * it leads to, or both its boxes when it has no label. An arrow back is marked with the box it
 * comes from, because the one it leads to stands somewhere else in the text.
 */
export const partOf = (target: Element): Range | undefined => {
  const part = target.closest('[data-part]');
  if (part === null) return;
  const parts = [...(part.closest('ol')?.querySelectorAll('[data-part]') ?? [])];
  const kind = (part as HTMLElement).dataset['part'];
  const index = parts.indexOf(part);
  const isFromBefore = kind === 'back' || part.textContent === '';
  const from = isFromBefore ? parts[index - 1] : part;
  const to = kind === 'arrow' ? parts[index + 1] : part;
  if (from === undefined || to === undefined) return;
  const range = document.createRange();
  range.setStart(from, 0);
  range.setEnd(to, to.childNodes.length);
  return range;
};

/** Where a passage stands on the page, a range for every piece of text it runs through. */
export const rangesOf = (place: string, passage: PassageQuote): Range[] => {
  const scope = scopeOf(place);
  if (scope === null) return [];
  const nodes = textNodesIn(scope);
  const found = findPassage(withoutSpaces(nodes.map(({ data }) => data).join('')), passage);
  if (found === undefined) return [];

  const ranges: Range[] = [];
  let count = 0;
  for (const node of nodes) {
    if (count >= found.end) break;
    const isBegun = count > found.start;
    let [from, to]: [number | undefined, number] = [undefined, 0];
    for (const {
      0: { length },
      index,
    } of node.data.matchAll(/\S/gu)) {
      if (count >= found.start && count < found.end) {
        from ??= index;
        to = index + length;
      }
      count += length;
    }
    if (from === undefined) continue;
    const range = document.createRange();
    // with the spaces to the pieces before and after it
    range.setStart(node, isBegun ? 0 : from);
    range.setEnd(node, count < found.end ? node.data.length : to);
    ranges.push(range);
  }
  return ranges;
};

/** Where the first line of a passage is, or of the closed part of a settled question it is in. */
export const lineOfPassage = (place: string, passage: PassageQuote): DOMRect | undefined => {
  const [range] = rangesOf(place, passage);
  return (
    range?.getClientRects()[0] ??
    range?.startContainer.parentElement
      ?.closest('details')
      ?.querySelector('summary')
      ?.getBoundingClientRect()
  );
};

/** Goes to a passage, or to its topic when the page hides it, like in a settled question. */
export const scrollToPassage = (place: string, passage: PassageQuote): void => {
  const target = rangesOf(place, passage)[0]?.startContainer.parentElement ?? scopeOf(place);
  target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
};
