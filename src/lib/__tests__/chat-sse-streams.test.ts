import { drainSseStreams, registerSseStream } from '@/lib/chat-sse-streams';

/**
 * The drain window is private, but every close is scheduled inside it, so advancing
 * the fake timers past any plausible window fires them all without coupling the
 * tests to the exact value.
 */
const PAST_THE_WINDOW_MS = 60_000;

describe('chat-sse-streams', () => {
  beforeEach(() => {
    jest.useFakeTimers();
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
  });
});
