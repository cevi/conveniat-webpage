import { shortTitles } from '@/features/hof-dashboard/utils/short-titles';

describe('shortTitles', () => {
  it('drops the words all of them begin with', () => {
    expect(
      shortTitles(['Materialbestellung Hof-Infrastruktur', 'Materialbestellung Stadtleben']),
    ).toEqual(['Hof-Infrastruktur', 'Stadtleben']);
    expect(shortTitles(['Material für den Hof', 'Material für das Stadtleben'])).toEqual([
      'den Hof',
      'das Stadtleben',
    ]);
  });

  it('keeps what nothing is shared of, a title on its own, and never leaves one empty', () => {
    expect(shortTitles(['Holz', 'Seile'])).toEqual(['Holz', 'Seile']);
    expect(shortTitles(['Materialbestellung Stadtleben'])).toEqual([
      'Materialbestellung Stadtleben',
    ]);
    expect(shortTitles(['Material', 'Material Holz'])).toEqual(['Material', 'Material Holz']);
  });
});
