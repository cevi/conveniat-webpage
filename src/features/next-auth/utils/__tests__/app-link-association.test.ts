import { readFileSync } from 'node:fs';
import path from 'node:path';

interface LinkComponent {
  '/': string;
  exclude?: boolean;
}

const readWellKnown = (name: string): unknown =>
  JSON.parse(readFileSync(path.join(process.cwd(), 'public/.well-known', name), 'utf8'));

const HANDLE_ALL_URLS = 'delegate_permission/common.handle_all_urls';

const iosRules = (
  readWellKnown('apple-app-site-association') as {
    applinks: { details: { appIDs: string[]; components: LinkComponent[] }[] };
  }
).applinks.details.map(({ appIDs, components }): [string, LinkComponent[]] => [
  appIDs.join(', '),
  components,
]);

const androidRules = (
  readWellKnown('assetlinks.json') as {
    target: { package_name: string };
    relation_extensions?: Record<string, { dynamic_app_link_components: LinkComponent[] }>;
  }[]
).flatMap(({ target, relation_extensions }): [string, LinkComponent[]][] => {
  const extension = relation_extensions?.[HANDLE_ALL_URLS];
  return extension === undefined
    ? []
    : [[target.package_name, extension.dynamic_app_link_components]];
});

describe('the association files of the native apps', () => {
  it('cover both apps on both platforms', () => {
    expect(iosRules).toHaveLength(2);
    expect(androidRules).toHaveLength(2);
  });

  // the first rule that matches an address decides, so the exclusion has to stand before the rest
  it.each([...iosRules, ...androidRules])('leave /api/ to the browser for %s', (_app, rules) => {
    expect(rules[0]).toMatchObject({ '/': '/api/*', exclude: true });
  });
});
