/**
 * The forms' titles without the word they all begin with: under "Materialbestellungen" nobody
 * needs to read "Materialbestellung" on each of them.
 */
export const shortTitles = (titles: readonly string[]): string[] => {
  const [first = '', ...others] = titles.map((title) => title.split(' '));
  if (others.length === 0) return [...titles];
  let shared = 0;
  while (
    shared < first.length - 1 &&
    others.every((words) => words.length > shared + 1 && words[shared] === first[shared])
  ) {
    shared += 1;
  }
  return titles.map((title) => title.split(' ').slice(shared).join(' '));
};
