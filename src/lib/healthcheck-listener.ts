import { findAppServer } from '@/lib/server-shutdown';
import { createLogger } from '@/utils/server-logger';
import type { Server } from 'node:net';
import { createServer } from 'node:net';

const logger = createLogger('healthcheck-listener');

/** The port the healthchecks in the compose files ask. */
export const HEALTHCHECK_PORT = 9465;

/**
 * Opens a second way into the app's HTTP server, for the healthcheck of Swarm alone.
 *
 * Node accepts one new connection per turn of its event loop, after it has served the open ones.
 * Under full load a new connection to the app's port waits behind every other new one, long enough
 * for the healthcheck to time out and for Swarm to kill a replica that is only busy. This port has
 * a queue of its own. Its connections go to the same server, so `/status` runs the same checks,
 * and a process whose event loop hangs still fails them.
 *
 * Reachable from inside the container only.
 */
export const startHealthcheckListener = (port: number = HEALTHCHECK_PORT): Server => {
  const listener = createServer((socket): void => {
    const appServer = findAppServer();
    if (appServer === undefined) {
      socket.destroy();
      return;
    }
    appServer.emit('connection', socket);
  });

  // Without a handler, a port that is taken would end the process.
  listener.on('error', (error): void => {
    logger.error('The healthcheck listener failed', { error });
  });
  listener.listen(port, '127.0.0.1');
  // the app's own server keeps the process alive
  listener.unref();

  return listener;
};
