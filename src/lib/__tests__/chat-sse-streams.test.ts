import { drainSseStreams, registerSseStream } from '@/lib/chat-sse-streams';

/**
 * The drain window is private, but every close is scheduled inside it, so advancing
 * the fake timers past any plausible window fires them all without coupling the
 * tests to the exact value.
 */
const PAST_THE_WINDOW_MS = 60_000;

/** The key the registry lives under on `globalThis`, see the module's docblock. */
const REGISTRY_KEY = Symbol.for('conveniat27.chatSseStreams');

describe('chat-sse-streams', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // The registry outlives a drain, because the process is shutting down; a fresh
    // one per test keeps the tests independent of each other.
    delete (globalThis as unknown as Record<symbol, unknown>)[REGISTRY_KEY];
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('registerSseStream', () => {
    it('closes a registered stream when the registry is drained', async () => {
      const close = jest.fn();
      registerSseStream(close);

      const draining = drainSseStreams();
      jest.advanceTimersByTime(PAST_THE_WINDOW_MS);
      await draining;

      expect(close).toHaveBeenCalledTimes(1);
    });

    it('does not close a stream that was unregistered before the drain', async () => {
      const close = jest.fn();
      const unregister = registerSseStream(close);
      unregister();

      const draining = drainSseStreams();
      jest.advanceTimersByTime(PAST_THE_WINDOW_MS);
      await draining;

      expect(close).not.toHaveBeenCalled();
    });

    it('ignores a second unregister', () => {
      const unregister = registerSseStream(jest.fn());
      unregister();

      expect(() => {
        unregister();
      }).not.toThrow();
    });

    it('closes a stream that registers while a drain is running', async () => {
      const first = jest.fn();
      registerSseStream(first);

      const draining = drainSseStreams();
      // A request that was still in `auth()` when the shutdown started registers
      // now, after the drain took its snapshot: the draining flag makes it close
      // itself soon after, instead of holding the process until the kill.
      const late = jest.fn();
      registerSseStream(late);

      jest.advanceTimersByTime(PAST_THE_WINDOW_MS);
      await draining;

      expect(first).toHaveBeenCalledTimes(1);
      expect(late).toHaveBeenCalledTimes(1);
    });
  });

  describe('drainSseStreams', () => {
    it('resolves when there are no streams', async () => {
      await expect(drainSseStreams()).resolves.toBeUndefined();
    });

    it('closes every registered stream', async () => {
      const closers = [jest.fn(), jest.fn(), jest.fn()];
      for (const close of closers) registerSseStream(close);

      const draining = drainSseStreams();
      jest.advanceTimersByTime(PAST_THE_WINDOW_MS);
      await draining;

      for (const close of closers) expect(close).toHaveBeenCalledTimes(1);
    });

    it('keeps draining the rest when one stream throws', async () => {
      const throwing = jest.fn((): void => {
        throw new Error('already gone');
      });
      const other = jest.fn();
      registerSseStream(throwing);
      registerSseStream(other);

      const draining = drainSseStreams();
      jest.advanceTimersByTime(PAST_THE_WINDOW_MS);
      await expect(draining).resolves.toBeUndefined();

      expect(other).toHaveBeenCalledTimes(1);
    });

    it('empties the registry, so a second drain closes nothing', async () => {
      const close = jest.fn();
      registerSseStream(close);

      const first = drainSseStreams();
      jest.advanceTimersByTime(PAST_THE_WINDOW_MS);
      await first;

      const second = drainSseStreams();
      jest.advanceTimersByTime(PAST_THE_WINDOW_MS);
      await second;

      expect(close).toHaveBeenCalledTimes(1);
    });

    it('shares one registry between module copies, the way the Next.js bundles do', async () => {
      // Next.js compiles the instrumentation hook, which drains, and the route
      // bundles, which register, into separate bundles with their own copy of this
      // module. The registry lives on `globalThis`, so both copies see the same
      // streams; a second module registry reproduces that here.
      let otherBundle: typeof import('@/lib/chat-sse-streams') | undefined;
      jest.isolateModules((): void => {
        otherBundle = jest.requireActual('@/lib/chat-sse-streams');
      });

      const close = jest.fn();
      registerSseStream(close);

      const draining = otherBundle?.drainSseStreams();
      jest.advanceTimersByTime(PAST_THE_WINDOW_MS);
      await draining;

      expect(close).toHaveBeenCalledTimes(1);
    });
  });
});
