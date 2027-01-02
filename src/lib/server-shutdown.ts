import { backgroundWorkDone } from '@/lib/background-work';
import { drainSseStreams } from '@/lib/chat-sse-streams';
import { createLogger } from '@/utils/server-logger';
import { Server } from 'node:http';

const logger = createLogger('server-shutdown');

/**
 * How long after the signal the requests still in flight, and the work they left running, may
 * hold the flush. A large download on a slow phone runs for minutes, and the container is killed
 * 30 s after the signal (`stop_grace_period`), so the rest of that time is kept for the flush.
 */
const REQUESTS_DEADLINE_MS = 20_000;

/** The parts of a shutdown the orchestrator needs, injected so they can be faked in tests. */
export interface ShutdownDependencies {
  /**
   * Flushes the buffered telemetry - spans, logs and metrics - to the collector.
   * Resolves once it has been handed over, rejects if the flush failed.
   */
  flushTelemetry: () => Promise<void>;
}

/**
 * Whether this process owns the exit.
 *
 * The deployment sets `NEXT_MANUAL_SIG_HANDLE` (the image does), which keeps Next.js
 * from registering its own SIGTERM handler: that handler exits the process as soon
 * as its `server.close()` completes, which for a replica without open streams is a
 * few milliseconds after the signal, before the flush below has run. With the
 * variable set, the handler in this module stops the listener, drains the streams,
 * waits for the requests still in flight, flushes and exits on its own terms.
 *
 * Without it Next's handler and this one race, and neither the drain nor the flush
 * is guaranteed to finish, so the image sets it. See #2794 step 3 and #2218.
 */
const ownsExit = (): boolean => {
  // eslint-disable-next-line n/no-process-env
  return process.env['NEXT_MANUAL_SIG_HANDLE'] === 'true';
};

/** The port the app listens on, read the same way the generated standalone `server.js` reads it. */
const appPort = (): number => {
  // eslint-disable-next-line n/no-process-env
  const parsed = Number.parseInt(process.env['PORT'] ?? '', 10);
  return Number.isNaN(parsed) || parsed === 0 ? 3000 : parsed;
};

/**
 * The HTTP server Next.js created for the app, or `undefined` when it cannot be found.
 *
 * `startServer` keeps the server to itself and never exposes it, so the only way to
 * reach it from the instrumentation is the list of handles the event loop holds.
 * That list also holds the Prometheus exporter's server on its own port, so the
 * app's port tells them apart. `process._getActiveHandles` is not in @types/node,
 * and a Node that ever drops it yields no handles: the shutdown then continues
 * without the listener close, which is what it did before this file existed.
 */
export const findAppServer = (): Server | undefined => {
  const getHandles = (process as { _getActiveHandles?: () => unknown[] })._getActiveHandles;
  if (getHandles === undefined) return undefined;
  return getHandles.call(process).find((handle): handle is Server => {
    if (!(handle instanceof Server)) return false;
    const address = handle.address();
    if (address === null || typeof address === 'string') return false;
    return address.port === appPort();
  });
};

/** What closing the listener leaves for the rest of the shutdown to finish. */
interface ClosedServer {
  /** Resolves once every connection is done, that is, every request in flight has finished. */
  inFlightDone: Promise<void>;
}

/**
 * Stops the listener from accepting new connections and returns what the shutdown
 * needs to wait for the rest. Returns `undefined` when there is no server to close,
 * so the caller can just await its parts.
 */
const closeAppServer = (): ClosedServer | undefined => {
  const server = findAppServer();
  if (server === undefined) {
    logger.warn(
      'Shutdown could not find the app server to close; exiting after the drain and the flush',
    );
    return undefined;
  }
  // Attached before `close()` is called: with no connections left the event can
  // fire before a listener added afterwards would ever run.
  const inFlightDone = new Promise<void>((resolve): void => {
    server.once('close', () => resolve());
  });
  server.close();
  server.closeIdleConnections();

  // The drain closes the streams over the next seconds, and a stream that just
  // closed leaves its keep-alive socket idle a moment later; sweep those while
  // waiting, so the wait holds only for the requests still in flight and not for
  // sockets the keep-alive timeout would reclaim on its own.
  const sweep = setInterval((): void => {
    server.closeIdleConnections();
  }, 250);
  // the deadline can end the wait while a request still holds the server open
  sweep.unref();
  void inFlightDone.finally((): void => {
    clearInterval(sweep);
  });

  return { inFlightDone };
};

/**
 * Waits for the requests still in flight and then for the work they left running, like the mails
 * of a form that has answered, but not longer than `ms`.
 */
const waitForWork = async (closedServer: ClosedServer | undefined, ms: number): Promise<void> => {
  const workDone = async (): Promise<void> => {
    await closedServer?.inFlightDone;
    await backgroundWorkDone();
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve): void => {
    timer = setTimeout((): void => {
      logger.warn(
        'Requests or background work still running at the shutdown deadline, flushing without them',
      );
      resolve();
    }, ms);
  });
  await Promise.race([workDone(), deadline]);
  clearTimeout(timer);
};

/**
 * Performs a graceful shutdown: stop accepting connections, drain the chat SSE
 * streams over a jittered window, wait for the requests and the background work until
 * {@link REQUESTS_DEADLINE_MS}, then flush the telemetry and - when this process owns the exit - exit.
 *
 * The drain comes before the flush so everything the drain records, the closes of
 * the streams and the logs of the requests still in flight, reaches the collector
 * too; the flush last, so the backlog of a rollout is not dropped. See #2794 step 3
 * and #2218.
 *
 * Every step is best effort: a failure is logged and must not skip the next one,
 * and nothing throws back into the signal handler.
 */
export const handleShutdown = async ({ flushTelemetry }: ShutdownDependencies): Promise<void> => {
  logger.info('Shutdown signal received, draining streams and flushing telemetry');

  const startedAt = Date.now();
  const exitOwned = ownsExit();

  // Stop accepting connections before the drain, so nothing new opens during the
  // window the closes are spread over.
  const closedServer = exitOwned ? closeAppServer() : undefined;

  try {
    await drainSseStreams();
  } catch (error: unknown) {
    logger.error('Draining the chat SSE streams during shutdown failed', { error });
  }

  // The drain closed the streams, but requests that were still running when the
  // listener closed finish on their own, and so do the mails of the forms they answered;
  // their logs should reach the collector.
  if (exitOwned) {
    await waitForWork(closedServer, REQUESTS_DEADLINE_MS - (Date.now() - startedAt));
  }

  try {
    await flushTelemetry();
  } catch (error: unknown) {
    logger.error('Telemetry flush during shutdown failed', { error });
  }

  if (exitOwned) {
    // 128 + 15, the exit code Next's own handler uses for SIGTERM, so the
    // orchestrator reads the stop as a signal termination and not a crash. This
    // process owns its exit by the deployment's choice (`NEXT_MANUAL_SIG_HANDLE`):
    // it ends on its own terms, after the drain and the flush, not by Next's
    // handler or the container's kill. See #2794 and #2218.
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(143);
  }
};

/**
 * Registers the SIGTERM handler that runs {@link handleShutdown}. Called once at
 * startup from the Node instrumentation.
 *
 * The deployment has to set `NEXT_MANUAL_SIG_HANDLE`, or Next's own handler exits
 * the process before the shutdown finishes, and give the container a
 * `stop_grace_period` longer than the drain window plus the flush, or the
 * orchestrator is killed mid-shutdown and the streams hang until the kill anyway.
 */
export const registerGracefulShutdown = ({ flushTelemetry }: ShutdownDependencies): void => {
  // A second SIGTERM while the shutdown runs must not start a second one: the
  // listener is already closed and the flush already handed over, and a second
  // drain would wait for a server close that already happened. Next guards its
  // own handler the same way.
  let shutdownStarted = false;
  process.on('SIGTERM', (): void => {
    if (shutdownStarted) return;
    shutdownStarted = true;
    void handleShutdown({ flushTelemetry });
  });
};
