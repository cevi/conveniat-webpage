import { accountLanguageOf, languageNameOf, otherLanguageOf } from '@/utils/account-language';

describe('the language of a person', () => {
  it('is unknown without a stored one, and for one no deployment serves', () => {
    expect(accountLanguageOf('fr')).toBe('fr');
    expect(accountLanguageOf(null)).toBeUndefined();
    expect(accountLanguageOf('it')).toBeUndefined();
  });

  it.each(['de', 'en', 'fr'] as const)('is no news to a reader of %s with the same one', (own) => {
    const shown = (['de', 'en', 'fr'] as const).filter((other) => otherLanguageOf(other, own));
    expect(shown).toHaveLength(2);
    expect(shown).not.toContain(own);
  });

  it('is named in the language of the reader', () => {
    expect(languageNameOf('fr', 'de')).toBe('Französisch');
    expect(languageNameOf('de', 'fr')).toBe('Allemand');
  });
});
