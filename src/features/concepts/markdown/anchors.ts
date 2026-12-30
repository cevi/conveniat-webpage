import { replaceUmlautsAndAccents } from '@/utils/replace-umlauts-and-accents';

/** The ids links in a text point to, like `#frage-warnstufen`. */
export const topicAnchor = (key: string): string => `thema-${key}`;
export const questionAnchor = (key: string): string => `frage-${key}`;

const COMMENT_ANCHOR = /^kommentar-(\d+)$/;

/** What a link to a comment ends with, by the number the page shows it with. */
export const commentAnchor = (number: number): string => `kommentar-${number}`;

/** The number of the comment a link leads to, or undefined for any other link. */
export const commentNumberOf = (anchor: string): number | undefined => {
  const number = COMMENT_ANCHOR.exec(anchor)?.[1];
  return number === undefined ? undefined : Number(number);
};

/** Between the topic and its subheading. No key holds two hyphens in a row. */
const HEADING_SEPARATOR = '--';

const MAX_HEADING_LENGTH = 60;

/**
 * The id of a subheading, like `thema-hof--eure-formulare`, added to those its topic has `taken`. A
 * subheading has no key, so its id changes with its words and names the topic for
 * `topicAnchorOf`.
 */
export const claimHeadingAnchor = (topicKey: string, title: string, taken: Set<string>): string => {
  const words = replaceUmlautsAndAccents(title)
    .replaceAll(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_HEADING_LENGTH)
    .replaceAll(/^-|-$/g, '');
  const base = `${topicAnchor(topicKey)}${HEADING_SEPARATOR}${words === '' ? 'titel' : words}`;
  let anchor = base;
  for (let count = 2; taken.has(anchor); count++) anchor = `${base}-${count}`;
  taken.add(anchor);
  return anchor;
};

/** The topic the id of a subheading is in, or undefined for any other id. */
export const topicAnchorOf = (anchor: string): string | undefined => {
  const end = anchor.indexOf(HEADING_SEPARATOR);
  return end === -1 ? undefined : anchor.slice(0, end);
};
