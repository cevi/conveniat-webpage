import { adminContentSecurityPolicy, siteContentSecurityPolicy } from '@/content-security-policy';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const STORAGE = 'https://storage.example.com';

const directivesOf = (policy: string): Map<string, string[]> =>
  new Map(
    policy.split('; ').map((directive) => {
      const [name = '', ...sources] = directive.split(' ');
      return [name, sources];
    }),
  );

/** What the block an editor places on a page loads from other servers. */
const EMBED_SOURCES: Record<string, [directive: string, source: string][]> = {
  youtubeEmbed: [
    ['script-src', 'https://www.youtube.com'],
    ['frame-src', 'https://www.youtube.com'],
  ],
  instagramEmbed: [
    ['script-src', 'https://www.instagram.com'],
    ['frame-src', 'https://www.instagram.com'],
  ],
  lokalheldenWidget: [
    ['script-src', 'https://www.lokalhelden.ch'],
    ['connect-src', 'https://www.lokalhelden.ch'],
    ['img-src', 'https://www.lokalhelden.ch'],
  ],
  swisstopoEmbed: [['connect-src', 'https://*.geo.admin.ch']],
};

describe('siteContentSecurityPolicy', () => {
  const site = directivesOf(
    siteContentSecurityPolicy({ storageOrigin: STORAGE, isProductionBuild: true }),
  );

  it('has an entry for every embed block an editor can place', () => {
    // generated from the CMS config, and CI refuses a stale copy
    const types = readFileSync(
      path.join(process.cwd(), 'src/features/payload-cms/payload-types.ts'),
      'utf8',
    );
    const embeds = [...types.matchAll(/blockType: '(\w*(?:embed|widget)\w*)'/gi)];

    expect(new Set(embeds.map(([, slug]) => slug))).toEqual(new Set(Object.keys(EMBED_SOURCES)));
  });

  it.each(Object.entries(EMBED_SOURCES))('lets the block %s load', (_slug, needed) => {
    for (const [directive, source] of needed) expect(site.get(directive)).toContain(source);
  });

  it('lets the browser upload to the storage and show its images', () => {
    expect(site.get('connect-src')).toContain(STORAGE);
    expect(site.get('img-src')).toContain(STORAGE);
  });
});

describe('both policies', () => {
  it.each([
    ['site', siteContentSecurityPolicy],
    ['admin', adminContentSecurityPolicy],
  ])('the %s policy allows eval in development only', (_name, policyFor) => {
    const options = { storageOrigin: undefined };

    expect(policyFor({ ...options, isProductionBuild: false })).toContain("'unsafe-eval'");
    expect(policyFor({ ...options, isProductionBuild: true })).not.toContain("'unsafe-eval'");
    expect(policyFor({ ...options, isProductionBuild: true })).not.toContain('undefined');
  });
});
