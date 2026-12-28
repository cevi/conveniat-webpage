/**
 * The registry of chat SSE streams that are currently open, and the graceful drain
 * that closes them on shutdown.
 *
 * A replica restart ends every stream it holds at the same instant, and each client
 * whose stream ends reconnects and resyncs at that same instant - a burst aimed at
 * the replicas still serving, on top of whatever the restart itself costs. Rather
 * than let the streams hang until the container is killed, the SIGTERM handler
 * drains this registry: it closes each stream at a jittered moment within
 * {@link DRAIN_WINDOW_MS}, so the reconnects - and the resyncs that follow, already
 * spread by `realtime-connection.ts` - arrive over a window instead of together.
 * See #2794 step 3.
 *
 * The chat SSE route registers a closer for every stream it opens and unregisters
 * it when the stream ends for any reason, so a stream that closed normally is never
 * drained.
 */

/** Ends one open stream. Called at most once, by the drain or by unregistering. */
type StreamCloser = () => void;

const openStreams = new Set<StreamCloser>();

/**
 * The window a shutdown spreads the closes over. Each stream closes at a random
 * moment inside it, so a few thousand reconnects do not all land at once. Kept
 * well short of the `stop_grace_period` the deployment gives the container, and of
 * the telemetry flush that runs before the drain, so every stream is closed before
 * the process is killed.
 */
const DRAIN_WINDOW_MS = 8000;

/**
 * Registers `close` as how to end one open stream, and returns the function that
 * unregisters it again. Idempotent to call the unregister more than once.
 *
 * The route calls this as a stream opens and the returned function from its
 * cleanup, so a stream that ends on its own leaves nothing behind for the drain.
 */
export const registerSseStream = (close: StreamCloser): (() => void) => {
  openStreams.add(close);
  let unregistered = false;
  return (): void => {
    if (unregistered) return;
    unregistered = true;
    openStreams.delete(close);
  };
};

/**
 * Closes every registered stream at a jittered moment within {@link DRAIN_WINDOW_MS}
 * and resolves once all of them have been closed.
 *
 * A closer that throws - a stream the client already left, say - does not stop the
 * others or reject: one stream that is already gone must not hold up the shutdown.
 * The registry is snapshotted and emptied up front, so the unregisters the closing
 * streams trigger are harmless and a second drain has nothing left to close.
 */
export const drainSseStreams = async (): Promise<void> => {
  const streams = [...openStreams];
  openStreams.clear();
  if (streams.length === 0) return;

  await Promise.all(
    streams.map(
      (close): Promise<void> =>
        new Promise((resolve): void => {
          const delay = Math.floor(Math.random() * DRAIN_WINDOW_MS);
          setTimeout((): void => {
            try {
              close();
            } catch {
              // Already closed by the client going away; nothing left to drain.
            }
            resolve();
          }, delay);
        }),
    ),
  );
};
