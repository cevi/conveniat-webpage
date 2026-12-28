import { readOneFormTitle } from '@/features/payload-cms/payload-cms/plugins/form/one-form-title';

const read = (value: unknown): unknown =>
  readOneFormTitle({ value } as Parameters<typeof readOneFormTitle>[0]);

describe('readOneFormTitle', () => {
  it.each([
    ['one name', 'Kontakt', 'Kontakt'],
    ['a title per language', { fr: 'Contact FR', de: 'Kontakt' }, 'Kontakt'],
    ['a title in French only', { fr: 'Contact FR' }, 'Contact FR'],
    ['no title in any language', { de: '' }, null],
    ['no title', undefined, undefined],
  ])('reads %s', (_, stored, expected) => {
    expect(read(stored)).toBe(expected);
  });
});
