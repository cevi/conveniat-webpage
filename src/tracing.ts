import build from '@/build';
import { BackgroundPollSampler } from '@/lib/background-poll-sampler';
import { bindInstrumentationsToProvider } from '@/lib/bind-instrumentations';
import { registerEventLoopDelayMetrics } from '@/lib/event-loop-metrics';
import { exportOutsideRender } from '@/lib/export-outside-render';
import { FetchSpanNameProcessor } from '@/lib/fetch-span-name-processor';
import { registerGcMetrics } from '@/lib/gc-metrics';
import { HealthCheckSampler } from '@/lib/health-check-sampler';
import { createPrismaInstrumentation } from '@/lib/prisma-instrumentation';
import { releaseAttributes } from '@/lib/release-attributes';
import { replicaAttributes } from '@/lib/replica-attributes';
import { RequestSpanProcessor } from '@/lib/request-span';
import { registerRuntimeMemoryMetrics } from '@/lib/runtime-memory-metrics';
import { bindPendingGauges } from '@/lib/telemetry/metrics';
import { diag, DiagConsoleLogger, type DiagLogger, DiagLogLevel } from '@opentelemetry/api';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { HostMetrics } from '@opentelemetry/host-metrics';
import { MongooseInstrumentation } from '@opentelemetry/instrumentation-mongoose';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { NodeSDK } from '@opentelemetry/sdk-node';
import {
  AlwaysOnSampler,
  BatchSpanProcessor,
  type IdGenerator,
  ParentBasedSampler,
  TraceIdRatioBasedSampler,
} from '@opentelemetry/sdk-trace';

/**
 * Custom ID generator that uses `crypto.getRandomValues()` instead of `Math.random()`.
 *
 * Next.js 16's prerender guard intercepts `Math.random()` inside `'use cache'` and
 * ISR/static-generation contexts, causing `NEXT_STATIC_GEN_BAILOUT` errors when
 * OpenTelemetry's default `RandomIdGenerator` creates span/trace IDs via `Math.random()`.
 *
 * `crypto.getRandomValues()` is available in both Node.js and Edge Runtime environments
 * (unlike `node:crypto`) and is not intercepted by the prerender guard.
 *
 * @see https://github.com/vercel/next.js/issues/54751
 */
class CryptoIdGenerator implements IdGenerator {
  generateTraceId(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  generateSpanId(): string {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
}

// Environment variables with fallbacks
const TRACE_URL =
  // eslint-disable-next-line n/no-process-env
  process.env['OTEL_EXPORTER_OTLP_TRACES_ENDPOINT'] ?? 'http://tempo:4318/v1/traces';
// eslint-disable-next-line n/no-process-env
const LOG_URL = process.env['OTEL_EXPORTER_OTLP_LOGS_ENDPOINT'] ?? 'http://loki:3100/otlp/v1/logs';
// eslint-disable-next-line n/no-process-env
const METRICS_PORT = Number.parseInt(process.env['OTEL_EXPORTER_PROMETHEUS_PORT'] ?? '9464', 10);

/**
 * Tenant for the shared Loki and Tempo instances.
 *
 * Both run with multi-tenancy enabled, so every write must carry this header —
 * without it the backend rejects the request rather than falling back to a
 * default tenant. Set explicitly rather than via `OTEL_EXPORTER_OTLP_HEADERS`,
 * because the exporters below are constructed with explicit config objects.
 */
// eslint-disable-next-line n/no-process-env
const TENANT_ID = process.env['OTEL_TENANT_ID'] ?? 'default';

const tenantHeaders = { 'X-Scope-OrgID': TENANT_ID };

const traceExporter = exportOutsideRender(
  new OTLPTraceExporter({
    url: TRACE_URL,
    headers: tenantHeaders,
    concurrencyLimit: 10,
    timeoutMillis: 5000,
  }),
);

const logExporter = exportOutsideRender(
  new OTLPLogExporter({
    url: LOG_URL,
    headers: tenantHeaders,
    concurrencyLimit: 10,
    timeoutMillis: 5000,
  }),
);

// Initialize Prometheus Exporter for Pull-based metrics
const metricsReader = new PrometheusExporter(
  {
    port: METRICS_PORT,
    host: '0.0.0.0', // Listen on all interfaces
    // the replica's node and task on every series, not only on `target_info`, so a panel can
    // name a replica without joining every query against `target_info`; see `replicaAttributes`
    withResourceConstantLabels: /^(host\.name|service\.instance\.id)$/,
  },
  () => {
    console.log(`Prometheus metrics exporter started on port ${METRICS_PORT}`);
  },
);

/**
 * Suppresses known-noisy OpenTelemetry diagnostics.
 *
 * This deliberately does NOT suppress connection failures. An earlier version
 * swallowed every message mentioning `tempo`, `4318`, `ECONNREFUSED` or
 * `ENOTFOUND`, which hid the fact that the log pipeline had never successfully
 * delivered a single record to Loki. Export failures must stay visible.
 */
class IgnoreKnownOtelNoiseLogger implements DiagLogger {
  constructor(private readonly logger: DiagLogger = new DiagConsoleLogger()) {}

  error(message: string, ...args: unknown[]): void {
    if (this.shouldIgnore(message, args)) return;
    this.logger.error(message, ...args);
  }

  warn(message: string, ...args: unknown[]): void {
    if (this.shouldIgnore(message, args)) return;
    this.logger.warn(message, ...args);
  }

  info(message: string, ...args: unknown[]): void {
    if (this.shouldIgnore(message, args)) return;
    this.logger.info(message, ...args);
  }

  debug(message: string, ...args: unknown[]): void {
    if (this.shouldIgnore(message, args)) return;
    this.logger.debug(message, ...args);
  }

  verbose(message: string, ...args: unknown[]): void {
    if (this.shouldIgnore(message, args)) return;
    this.logger.verbose(message, ...args);
  }

  private shouldIgnore(message: string, args: unknown[]): boolean {
    const message_ = typeof message === 'string' ? message : '';

    // Suppress clock skew warnings from MongoDB instrumentation
    // This is a known issue: https://github.com/open-telemetry/opentelemetry-js/issues/4363
    if (message_.includes('Inconsistent start and end time')) {
      return true;
    }

    // Suppress "operation on ended span" warnings - happens when async callbacks
    // try to modify a span after it's ended (timing race in instrumentation)
    if (
      message_.includes('Operation attempted on ended Span') ||
      message_.includes('Cannot execute the operation on ended Span')
    ) {
      return true;
    }

    return args.some((argument) => this.checkArgument(argument));
  }

  private checkArgument(argument: unknown): boolean {
    if (argument === null || argument === undefined) return false;

    const serialized = typeof argument === 'string' ? argument : JSON.stringify(argument);
    return (
      serialized.includes('Inconsistent start and end time') ||
      serialized.includes('Operation attempted on ended Span')
    );
  }
}

// For troubleshooting, set the log level to DiagLogLevel.DEBUG
diag.setLogger(new IgnoreKnownOtelNoiseLogger(), DiagLogLevel.WARN);

// eslint-disable-next-line n/no-process-env
const POSTHOG_HOST = process.env['NEXT_PUBLIC_POSTHOG_HOST'] ?? 'https://eu.i.posthog.com';
// eslint-disable-next-line n/no-process-env
const POSTHOG_KEY = process.env['NEXT_PUBLIC_POSTHOG_KEY'];

/**
 * PostHog log forwarding is only wired up when an API key is actually present.
 *
 * Without the key the exporter would authenticate as `Bearer undefined`, and
 * every batch would be rejected, retried and logged. This was latent while
 * nothing in the application emitted log records; now that Payload's logs are
 * bridged in, the pipeline finally has input. The konekta deployment ships with
 * an empty `NEXT_PUBLIC_POSTHOG_KEY`, so it would have hit exactly this.
 */
const postHogLogExporter =
  POSTHOG_KEY === undefined || POSTHOG_KEY === ''
    ? undefined
    : exportOutsideRender(
        new OTLPLogExporter({
          url: `${POSTHOG_HOST}/i/v1/logs`,
          headers: {
            Authorization: `Bearer ${POSTHOG_KEY}`,
          },
        }),
      );

if (postHogLogExporter === undefined) {
  console.info('NEXT_PUBLIC_POSTHOG_KEY is not set — PostHog log forwarding is disabled.');
}

/**
 * Telemetry identity of this deployment.
 *
 * These are read explicitly rather than relying on `OTEL_SERVICE_NAME` and
 * `OTEL_RESOURCE_ATTRIBUTES`: the SDK is configured with
 * `autoDetectResources: false` below, which disables the `envDetector` that
 * would normally pick those up. Setting them via the standard environment
 * variables alone has no effect here.
 */
// eslint-disable-next-line n/no-process-env
const SERVICE_NAME = process.env['OTEL_SERVICE_NAME'] ?? 'conveniat27-app';
// eslint-disable-next-line n/no-process-env
const SERVICE_NAMESPACE = process.env['OTEL_SERVICE_NAMESPACE'] ?? 'conveniat27';
// eslint-disable-next-line n/no-process-env
const DEPLOYMENT_ENVIRONMENT = process.env['DEPLOYMENT_ENV'] ?? 'development';

/**
 * Head sampling ratio, between 0 and 1.
 *
 * Deployments leave this unset and send every trace to the OpenTelemetry
 * Collector in the shared observability stack, which keeps errors, slow requests
 * and a share of the rest for Tempo, and computes the RED metrics from all of
 * them. A ratio below 1 here drops traces before the collector can see whether
 * they failed. It remains for a deployment that exports straight to Tempo.
 */
const SAMPLING_RATIO = ((): number => {
  // eslint-disable-next-line n/no-process-env
  const raw = process.env['OTEL_TRACES_SAMPLER_ARG'];
  if (raw === undefined) return 1;

  const parsed = Number.parseFloat(raw);
  if (Number.isNaN(parsed) || parsed < 0 || parsed > 1) {
    console.warn(`Invalid OTEL_TRACES_SAMPLER_ARG "${raw}", falling back to 1.0`);
    return 1;
  }
  return parsed;
})();

// One span per Payload query, named `<operation> <collection>` (`find generic-pages`), so a
// trace shows the queries behind a Payload operation, the populate of `depth` included.
//
// It patches `mongoose` when Node loads it, which only happens because `mongoose` is a
// direct dependency, pinned to the exact version `@payloadcms/db-mongodb` pins: only then
// can Next.js resolve it from the project root and keep it external, as its built-in list
// asks. Bundled, as it was below `@payloadcms/db-mongodb` alone, no span was ever produced.
// Raise both versions together.
//
// No `dbStatementSerializer`: without one the span carries no query text, and the
// conditions of a query hold names and email addresses. The MongoDB driver is not
// instrumented on top; one span per query is enough, and the driver Payload uses is
// bundled inside `mongoose`.
const mongooseInstrumentation = new MongooseInstrumentation({ requireParentSpan: true });

/** Bound to the registered provider after `sdk.start()`, see `bindDatabaseInstrumentations`. */
const databaseInstrumentations = [mongooseInstrumentation, createPrismaInstrumentation()];

export const sdk = new NodeSDK({
  traceExporter,
  metricReaders: [metricsReader],
  idGenerator: new CryptoIdGenerator(),
  spanProcessors: [
    // before the exporter, so the span is renamed by the time it is exported
    new FetchSpanNameProcessor(),
    // remembers each request's server spans, so code further down can annotate them
    new RequestSpanProcessor(),
    new BatchSpanProcessor({
      exporter: traceExporter,
      exportTimeoutMillis: 5000,
      maxQueueSize: 2048,
      scheduledDelayMillis: 5000,
      maxExportBatchSize: 512,
    }),
  ],
  logRecordProcessors: [
    new BatchLogRecordProcessor({
      exporter: logExporter,
      exportTimeoutMillis: 5000,
      maxQueueSize: 2048,
      scheduledDelayMillis: 5000,
      maxExportBatchSize: 512,
    }),
    ...(postHogLogExporter === undefined
      ? []
      : [
          new BatchLogRecordProcessor({
            exporter: postHogLogExporter,
            exportTimeoutMillis: 5000,
            maxQueueSize: 2048,
            scheduledDelayMillis: 5000,
            maxExportBatchSize: 512,
          }),
        ]),
  ],
  resource: resourceFromAttributes({
    'service.namespace': SERVICE_NAMESPACE,
    // Distinguishes conveniat27 production from development, which otherwise
    // report an identical service name into the same shared backend.
    'deployment.environment.name': DEPLOYMENT_ENVIRONMENT,
    ...releaseAttributes(build),
    // eslint-disable-next-line n/no-process-env
    ...replicaAttributes(process.env),
  }),
  serviceName: SERVICE_NAME,
  sampler: new BackgroundPollSampler(
    new HealthCheckSampler(
      new ParentBasedSampler({
        root:
          SAMPLING_RATIO >= 1
            ? new AlwaysOnSampler()
            : new TraceIdRatioBasedSampler(SAMPLING_RATIO),
      }),
    ),
  ),
  autoDetectResources: false,
  instrumentations: [
    ...databaseInstrumentations,
    // NOTE: no PinoInstrumentation here. It patches the `pino` module via
    // require-in-the-middle, which only sees packages resolved by Node's real
    // `require`; Next.js bundles pino into the standalone output, so the patch
    // never applies and no log record is produced. Payload's logs reach this
    // pipeline through the destination stream in
    // `@/features/payload-cms/payload-cms/utils/otel-log-destination` instead.
  ],
});

/**
 * Starts the process-level instruments: host metrics, the Node memory, event loop and garbage
 * collection metrics, and the gauges `@/lib/telemetry/metrics` was handed before the SDK was up.
 *
 * Call this right after `sdk.start()`. The metrics API keeps no proxy for a provider that is
 * not registered yet, so an instrument created earlier stays a no-op for the life of the
 * process. `HostMetrics` binds its meter in its constructor; built at module scope here, it
 * lost every `system.*` and `process.*` series that way, which is why issue #1659 could only
 * infer why the containers were being killed. Everything else defines its instruments through
 * `@/lib/telemetry/metrics`, which binds them on first use.
 */
export const startRuntimeMetrics = (): void => {
  bindPendingGauges();
  const hostMetrics = new HostMetrics({ name: 'host-metrics' });
  hostMetrics.start();
  registerRuntimeMemoryMetrics();
  registerEventLoopDelayMetrics();
  registerGcMetrics();
};

/**
 * Hands the database instrumentations the provider `sdk.start()` registered; call right after
 * it. Without this they record nothing in the Next.js server, see
 * `bindInstrumentationsToProvider`.
 */
export const bindDatabaseInstrumentations = (): void => {
  bindInstrumentationsToProvider(databaseInstrumentations);
};
