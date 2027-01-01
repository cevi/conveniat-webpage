import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

import { trpcAnswer } from './offline-app-data';

/** A signed-in user the dashboard greets, with every field its schema asks for. */
const SESSION = {
  user: { uuid: '1', group_ids: [], email: 'lena@cevi.ch', name: 'Lena Muster' },
  expires: '2100-01-01T00:00:00.000Z',
};

export interface SlowServer {
  url: string;
  /** How long pages, the session and tRPC take to answer; files of the build are never held. */
  delayMs: number;
  /** How long the script of the service worker takes, which is when the worker can start. */
  workerDelayMs: number;
  /** Whether a part of every page fails on the server, see `failToRender`. */
  failsToRender: boolean;
  /**
   * Whether the server runs the next release, with a service worker and files of its own, see
   * `ofNextRelease`. The files of the release before are gone then.
   */
  runsNextRelease: boolean;
  /** Whether the files of the next release get lost on the way, as on a bad connection. */
  losesNextFiles: boolean;
  close: () => void;
}

/**
 * The page as it arrives when a part of it throws on the server: still a 200, with an error in the
 * Flight data. `data-failed` on the body tells it from the saved copy.
 */
const failToRender = (html: string): string => {
  const end = html.lastIndexOf('</script>') + '</script>'.length;
  const row = JSON.stringify([1, 'fffff:E{"digest":"4218104096"}\n']);
  return `${html.slice(0, end)}<script>self.__next_f.push(${row})</script>${html.slice(end)}`.replace(
    '<body',
    '<body data-failed',
  );
};

const RELEASE_FILES = 'static/chunks/';
const NEXT_RELEASE_FILES = `${RELEASE_FILES}n-`;

/**
 * The commit the next release is built from. Scripts put the build id together from it, so it is
 * what differs between two builds. As long as the one it stands in for.
 */
const nextCommitOf = (commit: string): string =>
  commit.slice(0, -1) + (commit.endsWith('0') ? '1' : '0');

/**
 * A page, a payload, a script or the service worker as the next release would send it: it is of
 * another build, and every script and style has another address. `data-next-release` on the body
 * tells a page from the saved copy.
 */
const ofNextRelease = (body: string, commit: string): string =>
  body
    .replaceAll(RELEASE_FILES, NEXT_RELEASE_FILES)
    .replaceAll(commit, nextCommitOf(commit))
    .replace('<body', '<body data-next-release');

/**
 * Puts a server in front of the app that answers the session and tRPC itself and can hold back
 * its answers.
 *
 * Not `context.route`: Playwright turns the browser's cache off while it routes requests, so the
 * service worker sees every page load with `cache: 'reload'`, as if the user had reloaded it.
 */
export const startSlowServer = async (appUrl: string): Promise<SlowServer> => {
  const app = new URL(appUrl);
  const start = await fetch(new URL('/entrypoint', app));
  const commit = /data-dpl-id="[^"]*-(\w+)"/.exec(await start.text())?.[1] ?? 'unknown';
  const server = createServer((request, response) => {
    const requested = request.url ?? '/';
    const isNextFile = requested.includes(NEXT_RELEASE_FILES);
    if (isNextFile && slowServer.losesNextFiles) {
      request.destroy();
      return;
    }
    const isFile = requested.includes(RELEASE_FILES);
    if (isFile && isNextFile !== slowServer.runsNextRelease) {
      response.writeHead(404).end();
      return;
    }
    const path = requested
      .replace(NEXT_RELEASE_FILES, RELEASE_FILES)
      .replaceAll(nextCommitOf(commit), commit);
    const headers = { ...request.headers };
    if (slowServer.runsNextRelease) {
      // whole and uncompressed, as the answer is rewritten
      for (const name of ['accept-encoding', 'if-none-match', 'if-modified-since', 'range']) {
        delete headers[name];
      }
      const theirs = headers['x-deployment-id'];
      if (theirs !== undefined) {
        headers['x-deployment-id'] = String(theirs).endsWith(nextCommitOf(commit))
          ? String(theirs).replace(nextCommitOf(commit), commit)
          : 'another-build';
      }
    }
    const answer = (): void => {
      if (path.startsWith('/api/auth/session')) {
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(SESSION));
        return;
      }
      if (path.startsWith('/api/trpc/')) {
        response.setHeader('Content-Type', 'application/json');
        response.end(trpcAnswer(new URL(path, appUrl).href));
        return;
      }
      const forwarded = httpRequest(
        {
          hostname: app.hostname,
          port: app.port,
          path,
          method: request.method,
          headers,
        },
        (fromApp) => {
          const type = fromApp.headers['content-type'] ?? '';
          if (slowServer.runsNextRelease && /html|javascript|x-component|css/.test(type)) {
            const kept = { ...fromApp.headers };
            delete kept['content-length'];
            delete kept.etag;
            const buildOfPayload = kept['x-nextjs-deployment-id'];
            if (buildOfPayload !== undefined) {
              kept['x-nextjs-deployment-id'] = String(buildOfPayload).replace(
                commit,
                nextCommitOf(commit),
              );
            }
            response.writeHead(fromApp.statusCode ?? 502, kept);
            void text(fromApp).then((body) => response.end(ofNextRelease(body, commit)));
            return;
          }
          response.writeHead(fromApp.statusCode ?? 502, fromApp.headers);
          const isPage = type.includes('text/html');
          if (slowServer.failsToRender && isPage) {
            void text(fromApp).then((html) => response.end(failToRender(html)));
            return;
          }
          fromApp.pipe(response);
        },
      );
      forwarded.on('error', () => response.destroy());
      request.pipe(forwarded);
    };
    if (path.startsWith('/sw.js')) setTimeout(answer, slowServer.workerDelayMs);
    else setTimeout(answer, path.startsWith('/_next/') ? 0 : slowServer.delayMs);
  });
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));

  const slowServer: SlowServer = {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    delayMs: 0,
    workerDelayMs: 0,
    failsToRender: false,
    runsNextRelease: false,
    losesNextFiles: false,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
  return slowServer;
};
