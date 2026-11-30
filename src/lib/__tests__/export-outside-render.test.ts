import { exportOutsideRender } from '@/lib/export-outside-render';
import { context, type Context, createContextKey, ROOT_CONTEXT } from '@opentelemetry/api';
import {
  BasicTracerProvider,
  BatchSpanProcessor,
  type SpanExporter,
} from '@opentelemetry/sdk-trace-base';
import { AsyncLocalStorage } from 'node:async_hooks';

/** Stands in for the store Next.js reads to tell whether code runs in a prerender. */
const render = new AsyncLocalStorage<string>();

/** Where each export ran, and with which number of spans. */
const exports: { render: string | undefined; spans: number }[] = [];

const recordingExporter = (): SpanExporter => ({
  export: (spans, resultCallback): void => {
    exports.push({ render: render.getStore(), spans: spans.length });
    resultCallback({ code: 0 });
  },
  shutdown: (): Promise<void> => Promise.resolve(),
});

/** Ends enough spans inside a render to fill the batch, so the processor exports right there. */
const fillBatchInRender = (exporter: SpanExporter): void => {
  const tracer = new BasicTracerProvider({
    spanProcessors: [new BatchSpanProcessor(exporter, { maxExportBatchSize: 2 })],
  }).getTracer('test');
  render.run('prerender', () => {
    tracer.startSpan('one').end();
    tracer.startSpan('two').end();
  });
};

describe('exportOutsideRender', () => {
  beforeEach(() => {
    exports.length = 0;
  });

  it('exports a batch that fills up during a render outside of it', () => {
    fillBatchInRender(exportOutsideRender(recordingExporter()));

    expect(exports).toStrictEqual([{ render: undefined, spans: 2 }]);
  });

  it('is needed: the batch processor itself exports inside the render', () => {
    fillBatchInRender(recordingExporter());

    expect(exports).toStrictEqual([{ render: 'prerender', spans: 2 }]);
  });

  it('keeps the OpenTelemetry context, which says not to trace the export', () => {
    const contexts = new AsyncLocalStorage<Context>();
    context.setGlobalContextManager({
      active: () => contexts.getStore() ?? ROOT_CONTEXT,
      with: (active, callback, thisArgument, ...callbackArguments) =>
        contexts.run(active, () => callback.apply(thisArgument, callbackArguments)),
      bind: (_active, target) => target,
      enable() {
        return this;
      },
      disable() {
        return this;
      },
    });
    const key = createContextKey('suppressed');
    let seen: unknown;
    const exporter = exportOutsideRender<SpanExporter>({
      export: (): void => {
        seen = context.active().getValue(key);
      },
      shutdown: (): Promise<void> => Promise.resolve(),
    });

    render.run('prerender', () =>
      context.with(ROOT_CONTEXT.setValue(key, true), () => {
        exporter.export([], () => {});
      }),
    );
    context.disable();

    expect(seen).toBe(true);
  });
});
