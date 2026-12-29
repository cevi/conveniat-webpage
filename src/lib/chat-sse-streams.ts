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
 * drained. A stream that opens while a drain is already running closes itself soon
 * after it registers: the drain has taken its snapshot, and a stream missed by it
 * would hold the process until the container is killed.
 *
 * Kept on `globalThis`: Next.js compiles the instrumentation hook, which registers
 * the drain, and the route bundles, which register the streams, into separate
 * bundles that do not share module state. The same reason `request-span.ts` and
 * `telemetry/metrics.ts` keep theirs there.
 */

/** Ends one open stream. Called at most once, by the drain or by unregistering. */
type StreamCloser = () => void;

interface StreamRegistry {
  streams: Set<StreamCloser>;
  /**
   * Whether a drain has taken its snapshot. From then on every stream that
   * registers closes itself soon after, because the drain will never see it.
   */
  draining: boolean;
}

const REGISTRY_KEY = Symbol.for('conveniat27.chatSseStreams');

const registry = (): StreamRegistry => {
  const holder = globalThis as unknown as Record<symbol, StreamRegistry | undefined>;
  const existing = holder[REGISTRY_KEY];
  if (existing) return existing;
  const created: StreamRegistry = { streams: new Set(), draining: false };
  holder[REGISTRY_KEY] = created;
  return created;
};

/**
 * The window a shutdown spreads the closes over. Each stream closes at a random
 * moment inside it, so a few thousand reconnects do not all land at once. Kept
 * well short of the `stop_grace_period` the deployment gives the container, so
 * every stream is closed before the process is killed.
 */
const DRAIN_WINDOW_MS = 8000;

/**
 * Registers `close` as how to end one open stream, and returns the function that
 * unregisters it again. Idempotent to call the unregister more than once.
 *
 * The route calls this as a stream opens and the returned function from its
 * cleanup, so a stream that ends on its own leaves nothing behind for the drain.
 *
 * A stream that registers while a drain is running is not added to the registry -
 * the drain has already taken its snapshot - and closes itself soon after, so it
 * does not hold the process until the container is killed. Its unregister is a
 * no-op: the scheduled close ends the stream either way.
 */
export const registerSseStream = (close: StreamCloser): (() => void) => {
  const { streams, draining } = registry();
  if (draining) {
    setTimeout((): void => {
      try {
        close();
      } catch {
        // The stream is already gone; nothing left to close.
      }
    }, 0);
    return (): void => {
      // Nothing to unregister; the scheduled close ends the stream.
    };
  }
  streams.add(close);
  let unregistered = false;
  return (): void => {
    if (unregistered) return;
    unregistered = true;
    streams.delete(close);
  };
};

/**
 * Closes every registered stream at a jittered moment within {@link DRAIN_WINDOW_MS}
 * and resolves once all of them have been closed.
 *
 * A closer that throws - a stream the client already left, say - does not stop the
 * others or reject: one stream that is already gone must not hold up the shutdown.
 * The registry is snapshotted and emptied up front, and the snapshot marks the
 * registry as draining, so the unregisters the closing streams trigger are harmless,
 * streams that register from now on close themselves, and a second drain has nothing
 * left to close.
 */
export const drainSseStreams = async (): Promise<void> => {
  const reg = registry();
  // Set before the snapshot, in the same synchronous stretch: a stream that
  // registers from now on closes itself instead of waiting for a drain that
  // already ran.
  reg.draining = true;
  const snapshot = [...reg.streams];
  reg.streams.clear();
  if (snapshot.length === 0) return;

  await Promise.all(
    snapshot.map(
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
