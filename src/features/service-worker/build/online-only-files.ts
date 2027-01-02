import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';

/**
 * Runs at build time: `serwist.config.js` loads it with plain Node.js, so it imports nothing from
 * `@/`.
 */

/**
 * The route groups the worker leaves to the network, see `isPageWithoutWorker` in
 * `fetch-handler.ts`: the admin panel and the concept pages.
 */
const ONLINE_ONLY_ROUTE_GROUPS = ['(payload)', '(concepts)'];

const CLIENT_MANIFEST_SUFFIX = '_client-reference-manifest.js';

/** A script or style as the build names it, in its manifests and in the scripts that load it. */
const STATIC_FILE = /static\/(?:chunks|media)\/[\w.~-]+\.(?:js|css)/g;

const staticFilesIn = (text: string): string[] => text.match(STATIC_FILE) ?? [];

/**
 * What the client manifest of a route holds, as JSON. Next.js writes it as a script that puts the
 * paths together from parts, so its source does not contain them.
 */
const readClientManifest = (file: string): string => {
  const context: { globalThis: { __RSC_MANIFEST?: unknown } } = { globalThis: {} };
  runInNewContext(readFileSync(file, 'utf8'), context);
  return JSON.stringify(context.globalThis.__RSC_MANIFEST ?? {});
};

/**
 * Finds the scripts and styles that only pages without offline support load, which are most of the
 * admin panel. They stay out of the precache, and every phone is spared downloading them.
 *
 * It names a file only when such a route reaches it and no other route does. What a route reaches
 * are the files its manifests name, and the ones those load later.
 *
 * @param buildDirectory the output of `next build`, usually `.next`
 * @returns paths relative to it, like `static/chunks/0abc.js`
 * @throws when a script or style belongs to no route, or none is online only. The output of Next.js
 *   then looks different from what is read here, and a page could lack a script offline.
 */
export const findOnlineOnlyFiles = (buildDirectory: string): Set<string> => {
  const find = (pattern: string, folder = ''): string[] =>
    globSync(pattern, { cwd: path.join(buildDirectory, folder) }).map((file) =>
      path.join(folder, file),
    );
  const read = (file: string): string => readFileSync(path.join(buildDirectory, file), 'utf8');

  const shipped = new Set(find('static/chunks/**/*.{js,css}'));
  const sharedByAllRoutes = staticFilesIn(read('build-manifest.json'));
  const onlineOnly = new Set<string>();
  const offline = new Set<string>();
  for (const manifest of find(`server/app/**/*${CLIENT_MANIFEST_SUFFIX}`)) {
    const route = manifest.slice(0, -CLIENT_MANIFEST_SUFFIX.length);
    const isOnlineOnly = ONLINE_ONLY_ROUTE_GROUPS.some((group) => route.includes(`/${group}/`));
    const reached = isOnlineOnly ? onlineOnly : offline;

    const waiting = [
      ...sharedByAllRoutes,
      ...staticFilesIn(readClientManifest(path.join(buildDirectory, manifest))),
      ...find('*.json', route).flatMap((file) => staticFilesIn(read(file))),
    ];
    for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
      if (reached.has(file)) continue;
      reached.add(file);
      if (file.endsWith('.js') && shipped.has(file)) waiting.push(...staticFilesIn(read(file)));
    }
  }

  const ofNoRoute = [...shipped].filter((file) => !onlineOnly.has(file) && !offline.has(file));
  if (ofNoRoute.length > 0) {
    throw new Error(`No route loads these files of the build: ${ofNoRoute.join(', ')}`);
  }
  const result = onlineOnly.difference(offline);
  if (result.size === 0) throw new Error('Found no file that only the admin panel loads');
  return result;
};
