import { languageSwitchPath } from '@/utils/switch-language';

describe('languageSwitchPath', () => {
  it.each([
    ['/', '', 'fr', '/fr'],
    ['/kontakt', '', 'fr', '/fr/kontakt'],
    ['/fr/a-propos', '?q=1', 'en', '/en/a-propos?q=1'],
    ['/en', '', 'de', '/de'],
    ['/fr/', '', 'de', '/de'],
    ['/app/settings', '', 'de', '/app/settings'],
    ['/fr/app/schedule', '?id=1', 'en', '/app/schedule?id=1'],
    ['/application', '', 'fr', '/fr/application'],
    ['/enrolment', '', 'fr', '/fr/enrolment'],
  ])('%s%s in %s is %s', (pathname, search, locale, expected) => {
    expect(languageSwitchPath(locale as 'de' | 'fr' | 'en', pathname, search)).toBe(expected);
  });
});
