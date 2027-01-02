import { trackBackgroundWork } from '@/lib/background-work';
import { drainSseStreams } from '@/lib/chat-sse-streams';
import { handleShutdown, registerGracefulShutdown } from '@/lib/server-shutdown';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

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

/** Lets the pending promise chains of `handleShutdown` settle a little. */
const settle = async (): Promise<void> => {
  for (let index = 0; index < 5; index += 1) {
    await new Promise((resolve): void => {
      setImmediate(resolve);
    });
  }
};

/**
 * Captures the SIGTERM handler `registerGracefulShutdown` registers, instead of
 * really registering it, so the test neither leaks a listener nor races the
 * framework's own signal handling.
 */
const captureSigTermHandler = (): { handler: () => void; restore: () => void } => {
  let captured: (() => void) | undefined;
  const onSpy = jest.spyOn(process, 'on');
  onSpy.mockImplementation(((signal: string, handler: () => void): NodeJS.Process => {
    if (signal === 'SIGTERM') captured = handler;
    return process;
  }) as unknown as typeof process.on);
  return {
    handler: (): void => {
      if (captured === undefined) throw new Error('no SIGTERM handler was registered');
      captured();
    },
    restore: onSpy.mockRestore.bind(onSpy),
  };
};

/** Spies `process.exit`, which the shutdown must never really run in a test. */
const captureExit = (): jest.SpyInstance<never, [code?: string | number | null | undefined]> => {
  const exit = jest.spyOn(process, 'exit');
  // `process.exit` is typed to return `never`; in a test it has to return, so the
  // no-op is cast past that.
  exit.mockImplementation(((): void => undefined) as unknown as () => never);
  return exit;
};

describe('server-shutdown', () => {
  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    // The tests set these to drive the shutdown's two modes; the cleanup keeps
    // them from leaking into the next suite.
    // eslint-disable-next-line n/no-process-env
    delete process.env['NEXT_MANUAL_SIG_HANDLE'];
    // eslint-disable-next-line n/no-process-env
    delete process.env['PORT'];
  });

  describe('handleShutdown without owning the exit', () => {
    // NEXT_MANUAL_SIG_HANDLE unset: Next's own handler owns the exit, so this one
    // must not close the listener or exit; it only does its two best-effort steps.

    it('drains the streams before flushing the telemetry', async () => {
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

      expect(order).toEqual(['drain', 'flush']);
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

    it('leaves the listener open and does not exit', async () => {
      // The listener close belongs to whoever owns the exit; with Next's handler in
      // charge, closing it here would only race Next's own close.
      const server = http.createServer((_: http.IncomingMessage, response): void => {
        response.end('ok');
      });
      await new Promise<void>((resolve): void => {
        server.listen(0, '127.0.0.1', () => resolve());
      });
      // eslint-disable-next-line n/no-process-env
      process.env['PORT'] = String((server.address() as AddressInfo).port);
      const exit = captureExit();
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      mockDrain.mockImplementation((): Promise<void> => Promise.resolve());

      await handleShutdown({ flushTelemetry });

      expect(exit).not.toHaveBeenCalled();
      // The server still takes connections.
      const body = await new Promise<string>((resolve, reject): void => {
        http
          .get(
            { port: (server.address() as AddressInfo).port, host: '127.0.0.1' },
            (response): void => {
              let data = '';
              response.on('data', (chunk: Buffer): void => {
                data += chunk.toString();
              });
              response.on('end', (): void => resolve(data));
            },
          )
          .on('error', reject);
      });
      expect(body).toBe('ok');

      await new Promise<void>((resolve): void => {
        server.close(() => resolve());
      });
    });
  });

  describe('handleShutdown owning the exit (NEXT_MANUAL_SIG_HANDLE=true)', () => {
    beforeEach(() => {
      // eslint-disable-next-line n/no-process-env
      process.env['NEXT_MANUAL_SIG_HANDLE'] = 'true';
    });

    it('exits with 143 only after the drain and the flush finished', async () => {
      // No server listens on the port: the shutdown must carry on without the
      // listener close rather than wait for something that is not there.
      const order: string[] = [];
      const flushTelemetry = jest.fn((): Promise<void> => {
        order.push('flush');
        return Promise.resolve();
      });
      mockDrain.mockImplementation((): Promise<void> => {
        order.push('drain');
        return Promise.resolve();
      });
      const exit = jest.spyOn(process, 'exit').mockImplementation(((): void => {
        order.push('exit');
      }) as unknown as () => never);

      await handleShutdown({ flushTelemetry });

      expect(order).toEqual(['drain', 'flush', 'exit']);
      expect(exit).toHaveBeenCalledWith(143);
    });

    it('waits for the requests still in flight before flushing and exiting', async () => {
      // A request the handler never answers stays in flight until the test ends it:
      // the shutdown must hold the flush and the exit until then, and its logs must
      // reach the collector afterwards.
      let signalRequestStarted: (() => void) | undefined;
      const requestStarted = new Promise<void>((resolve): void => {
        signalRequestStarted = resolve;
      });
      const server = http.createServer(() => {
        // Hold the request open; the handler runs once the request is parsed, so
        // the connection is in flight, not idle, from here on.
        signalRequestStarted?.();
      });
      await new Promise<void>((resolve): void => {
        server.listen(0, '127.0.0.1', () => resolve());
      });
      const port = (server.address() as AddressInfo).port;
      // eslint-disable-next-line n/no-process-env
      process.env['PORT'] = String(port);

      const request = http.get({ port, host: '127.0.0.1' });
      let requestError: Error | undefined;
      request.on('error', (error: Error): void => {
        requestError = error;
      });
      await requestStarted;

      const exit = captureExit();
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      mockDrain.mockImplementation((): Promise<void> => Promise.resolve());

      const shutdown = handleShutdown({ flushTelemetry });
      await settle();

      // The listener is closed, but the in-flight request holds the server open.
      expect(requestError).toBeUndefined();
      expect(exit).not.toHaveBeenCalled();
      expect(flushTelemetry).not.toHaveBeenCalled();

      request.destroy();
      await shutdown;

      // The error the client sees is its own destroy, Node's ECONNRESET on a
      // request it never answered; what matters is that the shutdown held the
      // flush and the exit until the connection was really gone.
      expect(flushTelemetry).toHaveBeenCalledTimes(1);
      expect(exit).toHaveBeenCalledWith(143);
    });

    it('waits for work that runs on after its request was answered', async () => {
      let finishWork: (() => void) | undefined;
      trackBackgroundWork(
        new Promise<void>((resolve): void => {
          finishWork = resolve;
        }),
      );
      const exit = captureExit();
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      mockDrain.mockImplementation((): Promise<void> => Promise.resolve());

      const shutdown = handleShutdown({ flushTelemetry });
      await settle();
      expect(flushTelemetry).not.toHaveBeenCalled();
      expect(exit).not.toHaveBeenCalled();

      finishWork?.();
      await shutdown;
      expect(exit).toHaveBeenCalledWith(143);
    });

    it('waits for work a request starts while the shutdown waits for that request', async () => {
      let answer: (() => void) | undefined;
      let finishWork: (() => void) | undefined;
      let signalRequestStarted: (() => void) | undefined;
      const requestStarted = new Promise<void>((resolve): void => {
        signalRequestStarted = resolve;
      });
      const server = http.createServer((_request, response) => {
        answer = (): void => {
          trackBackgroundWork(
            new Promise<void>((resolve): void => {
              finishWork = resolve;
            }),
          );
          response.end();
        };
        signalRequestStarted?.();
      });
      await new Promise<void>((resolve): void => {
        server.listen(0, '127.0.0.1', () => resolve());
      });
      const port = (server.address() as AddressInfo).port;
      // eslint-disable-next-line n/no-process-env
      process.env['PORT'] = String(port);
      const closed = new Promise<void>((resolve): void => {
        server.once('close', () => resolve());
      });
      const answered = new Promise<void>((resolve): void => {
        http.get({ port, host: '127.0.0.1', agent: false }, (response) => {
          response.resume();
          response.on('close', () => resolve());
        });
      });
      await requestStarted;

      const exit = captureExit();
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      mockDrain.mockImplementation((): Promise<void> => Promise.resolve());
      const shutdown = handleShutdown({ flushTelemetry });
      await settle();

      answer?.();
      await Promise.all([answered, closed]);
      await settle();
      expect(exit).not.toHaveBeenCalled();

      finishWork?.();
      await shutdown;
      expect(exit).toHaveBeenCalledWith(143);
    });

    it('flushes and exits at the deadline when a request never finishes', async () => {
      // A large download on a slow phone outlasts the grace period of the container.
      let signalRequestStarted: (() => void) | undefined;
      const requestStarted = new Promise<void>((resolve): void => {
        signalRequestStarted = resolve;
      });
      const server = http.createServer(() => signalRequestStarted?.());
      await new Promise<void>((resolve): void => {
        server.listen(0, '127.0.0.1', () => resolve());
      });
      const port = (server.address() as AddressInfo).port;
      // eslint-disable-next-line n/no-process-env
      process.env['PORT'] = String(port);
      const request = http.get({ port, host: '127.0.0.1' });
      request.on('error', (): void => {
        // the test ends the request itself
      });
      await requestStarted;

      const exit = captureExit();
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      mockDrain.mockImplementation((): Promise<void> => Promise.resolve());
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
      try {
        const shutdown = handleShutdown({ flushTelemetry });
        await jest.advanceTimersByTimeAsync(19_000);
        expect(flushTelemetry).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(1000);
        await shutdown;
        expect(flushTelemetry).toHaveBeenCalledTimes(1);
        expect(exit).toHaveBeenCalledWith(143);
      } finally {
        jest.useRealTimers();
        const closed = new Promise<void>((resolve): void => {
          server.once('close', () => resolve());
        });
        request.destroy();
        await closed;
      }
    });

    it('does not wait for the keep-alive timeout on the sockets the closed streams leave', async () => {
      // A long-lived response, like an SSE stream. The drain ends it; its socket
      // then sits idle on a server that is already closed, and the keep-alive
      // timeout would reclaim it on its own seconds later. The shutdown sweeps
      // such sockets while it waits, so the exit does not stall on them.
      let endStream: (() => void) | undefined;
      const server = http.createServer((_: http.IncomingMessage, response): void => {
        response.write(':open\n\n');
        endStream = (): void => {
          response.end();
        };
      });
      await new Promise<void>((resolve): void => {
        server.listen(0, '127.0.0.1', () => resolve());
      });
      // eslint-disable-next-line n/no-process-env
      process.env['PORT'] = String((server.address() as AddressInfo).port);

      const streamRequest = http.get({
        port: (server.address() as AddressInfo).port,
        host: '127.0.0.1',
      });
      await new Promise<void>((resolve): void => {
        streamRequest.once('response', () => resolve());
      });

      const exit = captureExit();
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      // The drain closes the stream: the response ends, its socket turns idle.
      mockDrain.mockImplementation((): Promise<void> => {
        endStream?.();
        return Promise.resolve();
      });

      const startedAt = Date.now();
      await handleShutdown({ flushTelemetry });

      expect(exit).toHaveBeenCalledWith(143);
      // The sweep runs every 250 ms; without it the wait would hold until the
      // 5 s keep-alive timeout reclaimed the socket on its own.
      expect(Date.now() - startedAt).toBeLessThan(2000);
      streamRequest.destroy();
    });
  });

  describe('registerGracefulShutdown', () => {
    it('runs the shutdown from the SIGTERM handler', async () => {
      const { handler, restore } = captureSigTermHandler();
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());
      mockDrain.mockImplementation((): Promise<void> => Promise.resolve());

      registerGracefulShutdown({ flushTelemetry });
      handler();
      // The handler fires `handleShutdown` without awaiting it, so let its promise
      // chain settle before asserting.
      await settle();

      expect(flushTelemetry).toHaveBeenCalledTimes(1);
      expect(mockDrain).toHaveBeenCalledTimes(1);

      restore();
    });

    it('ignores a second SIGTERM while the shutdown runs', async () => {
      const { handler, restore } = captureSigTermHandler();
      let releaseDrain: (() => void) | undefined;
      mockDrain.mockImplementation(
        (): Promise<void> =>
          new Promise<void>((resolve): void => {
            releaseDrain = resolve;
          }),
      );
      const flushTelemetry = jest.fn((): Promise<void> => Promise.resolve());

      registerGracefulShutdown({ flushTelemetry });
      handler();
      // A duplicate signal while the first shutdown is still draining must not
      // start a second one: the listener is closed and the flush would run twice.
      handler();
      releaseDrain?.();
      await settle();

      expect(mockDrain).toHaveBeenCalledTimes(1);
      expect(flushTelemetry).toHaveBeenCalledTimes(1);

      restore();
    });
  });
});
