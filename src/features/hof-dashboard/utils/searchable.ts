/** A name as it is searched: lower case, without accents, so "zuri" finds "Züri 11". */
export const searchable = (value: string): string =>
  value
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase();
