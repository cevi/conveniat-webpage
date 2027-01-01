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
   * Whether the server runs the next release, whose pages name files the phone does not have, see
   * `ofNextRelease`.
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

const NEXT_RELEASE_FILES = '/_next/static/chunks/next-release/';

/**
 * The page as the next release would send it: every script and style has another address.
 * `data-next-release` on the body tells it from the saved copy.
 */
const ofNextRelease = (html: string): string =>
  html
    .replaceAll('/_next/static/chunks/', NEXT_RELEASE_FILES)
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
  const server = createServer((request, response) => {
    const requested = request.url ?? '/';
    const isNextFile = requested.startsWith(NEXT_RELEASE_FILES);
    if (isNextFile && slowServer.losesNextFiles) {
      request.destroy();
      return;
    }
    const path = requested.replace(NEXT_RELEASE_FILES, '/_next/static/chunks/');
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
          headers: request.headers,
        },
        (fromApp) => {
          response.writeHead(fromApp.statusCode ?? 502, fromApp.headers);
          const isPage = fromApp.headers['content-type']?.includes('text/html') === true;
          if (slowServer.failsToRender && isPage) {
            void text(fromApp).then((html) => response.end(failToRender(html)));
            return;
          }
          if (slowServer.runsNextRelease && isPage) {
            void text(fromApp).then((html) => response.end(ofNextRelease(html)));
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
