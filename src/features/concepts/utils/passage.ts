/*
Finds the passage of a text somebody commented on. The browser cuts it out of the page and the
server looks for it in the Markdown, and the two see different spaces and line breaks between the
same words. So both compare the letters alone.
*/

/** The letters just before a passage, which tell it from the same words somewhere else. */
export const CONTEXT_LENGTH = 40;

export const withoutSpaces = (text: string): string => text.replaceAll(/\s+/gu, '');

export interface PassageQuote {
  quote: string;
  /** the letters before it, without spaces */
  before: string;
}

/** How many letters at the end of two texts are the same. */
const sharedEnding = (one: string, other: string): number => {
  let length = 0;
  while (length < one.length && one.at(-1 - length) === other.at(-1 - length)) length += 1;
  return length;
};

/**
 * Where in a text without spaces a passage begins, or undefined when it is not there any more. Of
 * several places the one that follows the same words is taken.
 */
export const findPassage = (
  letters: string,
  { quote, before }: PassageQuote,
): { start: number; end: number } | undefined => {
  const wanted = withoutSpaces(quote);
  if (wanted === '') return undefined;
  let best: { start: number; shared: number } | undefined;
  for (
    let start = letters.indexOf(wanted);
    start !== -1;
    start = letters.indexOf(wanted, start + 1)
  ) {
    const shared = sharedEnding(before, letters.slice(Math.max(0, start - before.length), start));
    if (best === undefined || shared > best.shared) best = { start, shared };
  }
  return best === undefined ? undefined : { start: best.start, end: best.start + wanted.length };
};
