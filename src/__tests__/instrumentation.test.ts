import { onRequestError } from '@/instrumentation';
import type { Span } from '@opentelemetry/api';
import { SpanStatusCode, trace, TraceFlags } from '@opentelemetry/api';

const capturedCalls: unknown[][] = [];
const captureException = jest.fn((...parameters: unknown[]): void => {
  capturedCalls.push(parameters);
});
const flush = jest.fn().mockResolvedValue(void 0);

jest.mock('@/build', () => ({
  __esModule: true,
  default: { version: '0.0.0', git: { hash: 'hash', branch: 'branch' } },
}));

jest.mock('@/lib/http-client', () => ({ initHttpClient: jest.fn() }));

jest.mock('@/tracing', () => ({
  sdk: { start: jest.fn() },
  startRuntimeMetrics: jest.fn(),
}));

jest.mock('@/utils/otel-console-bridge', () => ({ installConsoleOtelBridge: jest.fn() }));

// konekta ships without a PostHog key, and `getPostHogServer()` then returns undefined.
let postHogConfigured = true;
jest.mock('@/lib/posthog-server', () => ({
  getPostHogServer: (): unknown => (postHogConfigured ? { captureException, flush } : undefined),
}));

// `onRequestError` only reports on the Node.js runtime.
// eslint-disable-next-line n/no-process-env
process.env['NEXT_RUNTIME'] = 'nodejs';

const emptyRequest = { path: '/', method: 'GET', headers: {} };

/**
 * The shape Next.js throws for a bail-out or a control-flow signal: an `Error` constructed with
 * no arguments, so `message` is the empty string and the identity sits on another property.
 */
const messagelessError = (extras: Record<string, string> = {}): Error =>
  // eslint-disable-next-line unicorn/error-message -- an empty message is exactly what is under test
  Object.assign(new Error(), extras);

const capturedError = (): Error => capturedCalls[0]?.[0] as Error;

const capturedProperties = (): Record<string, unknown> =>
  (capturedCalls[0]?.[1] as { properties: Record<string, unknown> } | undefined)
    ?.properties as Record<string, unknown>;

/**
 * Stands in for the span Next.js has entered by the time it calls `onRequestError`. There is no
 * SDK in the test environment, so without this the context manager is the no-op one and
 * `getActiveSpan()` always returns undefined.
 */
interface ActiveSpanStub {
  setStatus: jest.Mock;
  recordException: jest.Mock;
}

const withActiveSpan = (
  traceId = '4bf92f3577b34da6a3ce929d0e0e4736',
  spanId = '00f067aa0ba902b7',
  traceFlags = TraceFlags.SAMPLED,
): ActiveSpanStub => {
  const span = {
    spanContext: (): { traceId: string; spanId: string; traceFlags: number } => ({
      traceId,
      spanId,
      traceFlags,
    }),
    setStatus: jest.fn(),
    recordException: jest.fn(),
  };
  jest.spyOn(trace, 'getActiveSpan').mockReturnValue(span as unknown as Span);
  return span;
};

describe('onRequestError', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    capturedCalls.length = 0;
    postHogConfigured = true;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reports an error that has a message unchanged', async () => {
    const error = new Error('database connection refused');

    await onRequestError(error, emptyRequest, {});

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(capturedError()).toBe(error);
  });

  it("names a messageless error by its 'code' so the PostHog issue is readable", async () => {
    // What Next.js throws when a route cannot produce a static shell: an empty `Error` with the
    // real diagnostic printed through `console.error` instead of attached to the error.
    // see: https://github.com/cevi/conveniat-webpage/issues/1582
    await onRequestError(messagelessError({ code: 'NEXT_STATIC_GEN_BAILOUT' }), emptyRequest, {});

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(capturedError().message).toBe('NEXT_STATIC_GEN_BAILOUT');
  });

  it('keeps the stack of a messageless error so the reported frames still point at the throw', async () => {
    const bailout = messagelessError({ code: 'NEXT_STATIC_GEN_BAILOUT' });

    await onRequestError(bailout, emptyRequest, {});

    expect(capturedError().stack).toBe(bailout.stack);
  });

  it("names a messageless error by its 'digest' when it has one", async () => {
    await onRequestError(
      messagelessError({ digest: 'NEXT_REDIRECT;replace;/de;307;' }),
      emptyRequest,
      {},
    );

    expect(capturedError().message).toBe('NEXT_REDIRECT;replace;/de;307;');
  });

  it('falls back to the constructor name when the error carries nothing else', async () => {
    class TimeoutError extends Error {}

    await onRequestError(new TimeoutError(), emptyRequest, {});

    expect(capturedError().message).toBe('TimeoutError');
  });

  it('reports the ids of the span the request is being traced under', async () => {
    withActiveSpan('4bf92f3577b34da6a3ce929d0e0e4736', '00f067aa0ba902b7');

    await onRequestError(new Error('database connection refused'), emptyRequest, {});

    expect(capturedProperties()).toMatchObject({
      trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
      span_id: '00f067aa0ba902b7',
      trace_sampled: true,
    });
  });

  it('still reports the ids of an unsampled trace, marked as not in Tempo', async () => {
    // Head sampling drops most production traces, but their ids still join the Loki lines.
    withActiveSpan('4bf92f3577b34da6a3ce929d0e0e4736', '00f067aa0ba902b7', TraceFlags.NONE);

    await onRequestError(new Error('database connection refused'), emptyRequest, {});

    expect(capturedProperties()).toMatchObject({
      trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
      trace_sampled: false,
    });
  });

  it('reports without trace ids when no span is active', async () => {
    await onRequestError(new Error('database connection refused'), emptyRequest, {});

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(capturedProperties()).not.toHaveProperty('trace_id');
    expect(capturedProperties()).not.toHaveProperty('span_id');
  });

  it('drops an invalid span context rather than reporting an all-zero trace id', async () => {
    withActiveSpan('00000000000000000000000000000000', '0000000000000000');

    await onRequestError(new Error('database connection refused'), emptyRequest, {});

    expect(capturedProperties()).not.toHaveProperty('trace_id');
  });

  it('reports the pathname and method of the failing request', async () => {
    await onRequestError(
      new Error('database connection refused'),
      { path: '/de/programm', method: 'POST', headers: {} },
      {},
    );

    expect(capturedProperties()).toMatchObject({ $pathname: '/de/programm', method: 'POST' });
  });

  it('leaves the query string out of the reported pathname, since it can carry a preview token', async () => {
    await onRequestError(
      new Error('database connection refused'),
      { path: '/de/programm?preview-token=secret', method: 'GET', headers: {} },
      {},
    );

    expect(capturedProperties()['$pathname']).toBe('/de/programm');
  });

  it('reports the content type and the server action header of a POST', async () => {
    await onRequestError(
      new Error('database connection refused'),
      {
        path: '/de',
        method: 'POST',
        headers: { 'content-type': 'multipart/form-data; boundary=x', 'next-action': 'abc123' },
      },
      {},
    );

    expect(capturedProperties()).toMatchObject({
      'content-type': 'multipart/form-data; boundary=x',
      'next-action': 'abc123',
    });
  });

  it('reports a form POST without a server action header as having none', async () => {
    await onRequestError(
      new Error('database connection refused'),
      { path: '/de', method: 'POST', headers: { 'content-type': 'multipart/form-data' } },
      {},
    );

    expect(capturedProperties()).not.toHaveProperty('next-action');
  });

  it('marks the span of a reported error as failed, so tail sampling keeps its trace', async () => {
    const span = withActiveSpan();
    const error = new Error('database connection refused');

    await onRequestError(error, emptyRequest, {});

    expect(span.setStatus).toHaveBeenCalledWith({
      code: SpanStatusCode.ERROR,
      message: 'database connection refused',
    });
    expect(span.recordException).toHaveBeenCalledWith(error);
  });

  it('marks the span on a deployment without PostHog as well', async () => {
    postHogConfigured = false;
    const span = withActiveSpan();

    await onRequestError(new Error('database connection refused'), emptyRequest, {});

    expect(span.setStatus).toHaveBeenCalledWith(
      expect.objectContaining({ code: SpanStatusCode.ERROR }),
    );
    expect(captureException).not.toHaveBeenCalled();
  });

  it('leaves the span of a not-found request alone', async () => {
    const span = withActiveSpan();

    await onRequestError(messagelessError({ digest: 'NEXT_NOT_FOUND' }), emptyRequest, {});

    expect(span.setStatus).not.toHaveBeenCalled();
  });

  it('leaves the span alone for a message on the noise list', async () => {
    const span = withActiveSpan();

    await onRequestError(new Error('Object Not Found Matching Id: 3'), emptyRequest, {});

    expect(span.setStatus).not.toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  it('still drops a not-found sentinel instead of reporting it under its digest', async () => {
    await onRequestError(messagelessError({ digest: 'NEXT_NOT_FOUND' }), emptyRequest, {});

    expect(captureException).not.toHaveBeenCalled();
  });
});
