import { runOutsideRender } from '@/lib/run-outside-render';

/** What span and log exporters have in common. A method, so either one is assignable to it. */
interface TelemetryExporter {
  export(items: never, resultCallback: never): void;
}

/**
 * Lets an exporter work outside the render that triggered it.
 *
 * A batch processor exports as soon as its batch is full, inside the `span.end()` or log call
 * that filled it. During a prerender that is inside the async context of the render, and the
 * OTLP exporter reads `Date.now()`, for which Next.js aborts the prerender
 * (`NEXT_STATIC_GEN_BAILOUT`).
 *
 * The batch processor marks the export in the OpenTelemetry context as not to be traced, which
 * `runOutsideRender` carries over.
 *
 * @param exporter the exporter to change
 * @returns the same exporter
 */
export const exportOutsideRender = <Exporter extends TelemetryExporter>(
  exporter: Exporter,
): Exporter => {
  const exportItems = exporter.export.bind(exporter);
  exporter.export = (items: never, resultCallback: never): void => {
    runOutsideRender(() => exportItems(items, resultCallback));
  };
  return exporter;
};
