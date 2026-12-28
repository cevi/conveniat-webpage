import build from '@/build';
import { initHttpClient } from '@/lib/http-client';
import { registerGracefulShutdown } from '@/lib/server-shutdown';
import { bindDatabaseInstrumentations, sdk, startRuntimeMetrics } from '@/tracing';
import { installConsoleOtelBridge } from '@/utils/otel-console-bridge';

/**
 * Starts the Node-runtime side of the observability stack.
 *
 * Lives in its own module rather than in `src/instrumentation.ts` because Next.js compiles that
 * file for the Edge runtime as well as for Node, and every import here is Node-only: `undici`,
 * `node:util`, the `NodeSDK`, and `node:v8` by way of `@/lib/runtime-memory-metrics`. Imported
 * at module scope, they made the Edge instrumentation bundle fail to compile. `src/proxy.ts`
 * runs on that bundle, so the failure is not cosmetic.
 */
export const registerNodeInstrumentation = (): void => {
  // initialize the global HTTP client
  initHttpClient();

  // start the SDK
  console.log(
    `Starting OpenTelemetry SDK for ${build.version} (${build.git.hash}) on branch ${build.git.branch}`,
  );

  sdk.start();

  // Must come right after sdk.start(): the Mongoose and Prisma instrumentations otherwise keep
  // a provider that records nothing, and every database span is lost.
  bindDatabaseInstrumentations();

  // Must come after sdk.start(): it registers the gauges defined while the SDK was starting,
  // and the metrics API has no proxy for a provider that is not registered yet.
  startRuntimeMetrics();

  // Must come after sdk.start(): before the SDK registers a LoggerProvider the
  // logs API hands back a no-op logger, so anything captured earlier is dropped.
  installConsoleOtelBridge();

  // On SIGTERM, flush the telemetry and drain the chat SSE streams over a window so
  // clients reconnect spread out instead of all at once, and the process exits on
  // its own terms before the container's grace period runs out. See #2794 and #2218.
  registerGracefulShutdown({ flushTelemetry: (): Promise<void> => sdk.shutdown() });
};
