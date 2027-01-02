/**
 * Work that runs on after its request was answered, like sending the mails of a form.
 *
 * The HTTP server does not know about it, so a shutdown that only waits for the requests in
 * flight would cut it off. What is registered here is waited for as well, see
 * `server-shutdown.ts`.
 *
 * Kept on `globalThis`: Next.js compiles the instrumentation hook, which registers the shutdown,
 * and the route bundles, which start the work, into separate bundles that do not share module
 * state.
 */
const REGISTRY_KEY = Symbol.for('conveniat27.backgroundWork');

const registry = (): Set<Promise<void>> => {
  const holder = globalThis as unknown as Record<symbol, Set<Promise<void>> | undefined>;
  return (holder[REGISTRY_KEY] ??= new Set());
};

/**
 * Lets a shutdown wait for `work`.
 *
 * @param work handles its own errors: nobody is left to answer them to
 */
export const trackBackgroundWork = (work: Promise<void>): void => {
  const running = registry();
  running.add(work);
  const forget = (): void => {
    running.delete(work);
  };
  // `finally` would pass a rejection on to a promise nobody handles, which ends the process
  void work.then(forget, forget);
};

/** Resolves once no registered work is running, including what was registered meanwhile. */
export const backgroundWorkDone = async (): Promise<void> => {
  const running = registry();
  while (running.size > 0) await Promise.allSettled(running);
};
