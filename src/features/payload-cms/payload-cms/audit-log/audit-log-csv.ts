/**
 * A quoted cell. Names and titles are typed by people, and a spreadsheet runs a cell that starts
 * like a formula, so such a cell gets an apostrophe in front.
 */
export const toCsvCell = (value: string): string => {
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""')}"`;
};
