import { findOnlineOnlyFiles } from '@/features/service-worker/build/online-only-files';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ADMIN = '(payload)/admin/[[...segments]]/page';
const MAP = '(frontend)/[locale]/[design]/(app-pages)/app/map/page';

/** A client manifest the way Next.js writes it, with the paths put together when it runs. */
const clientManifest = (route: string, files: string[]): string => `(() => {
const p0 = "/_next/static/chunks/";
const s = [${files.map((file) => `p0+"${file}?dpl=1_0_0-abc"`).join(',')}];
(globalThis.__RSC_MANIFEST ??= {})["/${route}"] = { clientModules: { "1": { chunks: s } } };
})();`;

describe('the files only pages without offline support load', () => {
  let build: string;

  const write = (file: string, content: string): void => {
    const target = path.join(build, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  const addRoute = (route: string, files: string[], lazyFiles: string[] = []): void => {
    write(`server/app/${route}_client-reference-manifest.js`, clientManifest(route, files));
    const files_ = lazyFiles.map((file) => `static/chunks/${file}`);
    write(
      `server/app/${route}/react-loadable-manifest.json`,
      JSON.stringify({ 1: { files: files_ } }),
    );
  };
  const addFile = (name: string, loadsLater: string[] = []): void => {
    write(
      `static/chunks/${name}`,
      loadsLater.map((file) => `load("static/chunks/${file}")`).join(';'),
    );
  };

  beforeEach(() => {
    build = mkdtempSync(path.join(tmpdir(), 'online-only-files-'));
    write('build-manifest.json', JSON.stringify({ rootMainFiles: ['static/chunks/main.js'] }));
    for (const name of ['main.js', 'shared.js', 'editor.css', 'maplibre.js']) addFile(name);
    addFile('editor.js', ['editor-lazy.js']);
    addFile('editor-lazy.js', ['maplibre.js']);
    addFile('map.js', ['map-lazy.js']);
    addFile('map-lazy.js', ['maplibre.js']);
    addRoute(ADMIN, ['shared.js', 'editor.js'], ['editor.css']);
    addRoute(MAP, ['shared.js', 'map.js']);
  });

  afterEach(() => {
    rmSync(build, { recursive: true });
  });

  it('names what the admin panel loads, at once and later, and no other page does', () => {
    expect([...findOnlineOnlyFiles(build)].toSorted()).toEqual([
      'static/chunks/editor-lazy.js',
      'static/chunks/editor.css',
      'static/chunks/editor.js',
    ]);
  });

  it('keeps a file that a page of the app loads only later', () => {
    addRoute(ADMIN, ['shared.js', 'editor.js', 'map-lazy.js'], ['editor.css']);
    expect(findOnlineOnlyFiles(build)).not.toContain('static/chunks/map-lazy.js');
  });

  it('stops the build when a file belongs to no route it can read', () => {
    addFile('unknown.js');
    expect(() => findOnlineOnlyFiles(build)).toThrow('static/chunks/unknown.js');
  });

  it('stops the build when it finds nothing to leave out', () => {
    addRoute(ADMIN, ['shared.js']);
    addRoute(MAP, ['shared.js', 'map.js', 'editor.js', 'editor.css']);
    expect(() => findOnlineOnlyFiles(build)).toThrow('only the admin panel');
  });
});
