import { drainSseStreams } from '@/lib/chat-sse-streams';
import { handleShutdown, registerGracefulShutdown } from '@/lib/server-shutdown';

// The drain is the module's whole purpose, so it is faked here to observe the
// ordering and the failure handling without real streams or timers.
jest.mock('@/lib/chat-sse-streams', () => ({
  drainSseStreams: jest.fn((): Promise<void> => Promise.resolve()),
}));

// The logger writes straight to file descriptor 1, which Jest does not capture;
// fake it so the shutdown lines do not leak into the test output.
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): {
    trace: jest.Mock;
    debug: jest.Mock;
    info: jest.Mock;
    warn: jest.Mock;
    error: jest.Mock;
    fatal: jest.Mock;
  } => ({
    trace: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    fatal: jest.fn(),
  }),
}));

const mockDrain = jest.mocked(drainSseStreams);

describe('server-shutdown', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('handleShutdown', () => {
    it('flushes telemetry before draining the streams', async () => {
      const order: string[] = [];
      const flushTelemetry = jest.fn((): Promise<void> => {
        order.push('flush');
        return Promise.resolve();
      });
      mockDrain.mockImplementation((): Promise<void> => {
        order.push('drain');
        return Promise.resolve();
      });

      await handleShutdown({ flushTelemetry });

      expect(order).toEqual(['flush', 'drain']);
    });

    it('drains the streams even when the flush fails', async () => {
      const flushTelemetry = jest.fn((): Promise<void> => {
        throw new Error('collector unreachable');
      });
      mockDrain.mockImplementation((): Promise<void> => Promise.resolve());

      await expect(handleShutdown({ flushTelemetry })).resolves.toBeUndefined();

      expect(mockDrain).toHaveBeenCalledTimes(1);
    });

    it('resolves even when the drain fails', async () => {
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      mockDrain.mockRejectedValue(new Error('a stream would not close'));

      await expect(handleShutdown({ flushTelemetry })).resolves.toBeUndefined();

      expect(flushTelemetry).toHaveBeenCalledTimes(1);
    });
  });

  describe('registerGracefulShutdown', () => {
    it('runs the shutdown from the SIGTERM handler', async () => {
      let signalHandler: (() => void) | undefined;
      // Capture the handler instead of really registering it, so the test neither
      // leaks a listener nor races the framework's own signal handling.
      const onSpy = jest.spyOn(process, 'on');
      onSpy.mockImplementation(((signal: string, handler: () => void): NodeJS.Process => {
        if (signal === 'SIGTERM') signalHandler = handler;
        return process;
      }) as unknown as typeof process.on);

      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      mockDrain.mockImplementation((): Promise<void> => Promise.resolve());

      registerGracefulShutdown({ flushTelemetry });
      expect(typeof signalHandler).toBe('function');

      signalHandler?.();
      // The handler fires `handleShutdown` without awaiting it, so let its promise
      // chain settle before asserting.
      await new Promise((resolve): void => {
        setImmediate(resolve);
      });

      expect(flushTelemetry).toHaveBeenCalledTimes(1);
      expect(mockDrain).toHaveBeenCalledTimes(1);

      onSpy.mockRestore();
    });
  });
});
