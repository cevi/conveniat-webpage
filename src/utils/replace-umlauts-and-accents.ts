/** Writes a text in lower case with the letters an address can carry, like "Höfe" as "hoefe". */
export const replaceUmlautsAndAccents = (input: string): string => {
  return input
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss')
    .replaceAll(/[éèêë]/g, 'e')
    .replaceAll(/[àâ]/g, 'a')
    .replaceAll(/[îï]/g, 'i')
    .replaceAll('ô', 'o')
    .replaceAll(/[ùû]/g, 'u')
    .replaceAll('ç', 'c');
};
