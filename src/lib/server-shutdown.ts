import { drainSseStreams } from '@/lib/chat-sse-streams';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('server-shutdown');

/** The parts of a shutdown the orchestrator needs, injected so they can be faked in tests. */
export interface ShutdownDependencies {
  /**
   * Flushes the buffered telemetry - spans, logs and metrics - to the collector.
   * Resolves once it has been handed over, rejects if the flush failed.
   */
  flushTelemetry: () => Promise<void>;
}

/**
 * Performs a graceful shutdown: flush the telemetry, then drain the chat SSE
 * streams.
 *
 * Flushing comes first so the process cannot exit before the buffered records
 * reach the collector. Next's own SIGTERM handler exits the process as soon as its
 * `server.close()` completes, which is right after the last stream closes; draining
 * first would risk cutting a slow flush short, and the whole point is that the last
 * batch of a rollout is not dropped. The drain then closes each stream at a
 * jittered moment, so clients reconnect spread out instead of all at once.
 * See #2794 step 3 and #2218.
 *
 * Both steps are best effort: a failure in one is logged and must not skip the
 * other, and neither may throw back into the signal handler.
 */
export const handleShutdown = async ({ flushTelemetry }: ShutdownDependencies): Promise<void> => {
  logger.info('Shutdown signal received, flushing telemetry and draining streams');

  try {
    await flushTelemetry();
  } catch (error: unknown) {
    logger.error('Telemetry flush during shutdown failed', { error });
  }

  try {
    await drainSseStreams();
  } catch (error: unknown) {
    logger.error('Draining the chat SSE streams during shutdown failed', { error });
  }
};

/**
 * Registers the SIGTERM handler that runs {@link handleShutdown}. Called once at
 * startup from the Node instrumentation.
 *
 * The deployment has to give the container a `stop_grace_period` longer than the
 * drain window, or the orchestrator is killed mid-drain and the streams hang until
 * the kill anyway.
 */
export const registerGracefulShutdown = ({ flushTelemetry }: ShutdownDependencies): void => {
  process.on('SIGTERM', (): void => {
    void handleShutdown({ flushTelemetry });
  });
};
