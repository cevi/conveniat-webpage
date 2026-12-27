import { registerGcMetrics } from '@/lib/gc-metrics';
import { metrics } from '@opentelemetry/api';
import { PrometheusExporter, PrometheusSerializer } from '@opentelemetry/exporter-prometheus';
import * as sdkMetrics from '@opentelemetry/sdk-metrics';
import type * as PerfHooks from 'node:perf_hooks';
import type { PerformanceEntry } from 'node:perf_hooks';
import v8 from 'node:v8';
import vm from 'node:vm';

type EntryCallback = (list: { getEntries: () => PerformanceEntry[] }) => void;

/** The callbacks registered for `gc` entries. Only the test calls them, V8 collects when it likes. */
const mockCallbacks: EntryCallback[] = [];

jest.mock('node:perf_hooks', () => ({
  ...jest.requireActual<typeof PerfHooks>('node:perf_hooks'),
  PerformanceObserver: class {
    constructor(private readonly callback: EntryCallback) {}

    observe({ entryTypes }: { entryTypes: string[] }): void {
      if (entryTypes.includes('gc')) mockCallbacks.push(this.callback);
    }
  },
}));

const { constants, PerformanceObserver } = jest.requireActual<typeof PerfHooks>('node:perf_hooks');

const kindOf = (entry: PerformanceEntry): number | undefined =>
  (entry as PerformanceEntry & { detail?: { kind: number } }).detail?.kind;

/** Runs a full collection and returns the entry Node reports for it. */
const collectGarbage = async (): Promise<PerformanceEntry> => {
  const reported = new Promise<PerformanceEntry>((resolve) => {
    const observer = new PerformanceObserver((list) => {
      const major = list
        .getEntries()
        .find((entry) => kindOf(entry) === constants.NODE_PERFORMANCE_GC_MAJOR);
      if (major === undefined) return;
      observer.disconnect();
      resolve(major);
    });
    observer.observe({ entryTypes: ['gc'] });
  });
  v8.setFlagsFromString('--expose-gc');
  (vm.runInNewContext('gc') as () => void)();
  return reported;
};

describe('registerGcMetrics', () => {
  afterAll(() => {
    metrics.disable();
  });

  it('measures each collection once, by its kind and in seconds', async () => {
    const exporter = new PrometheusExporter({ preventServerStart: true });
    metrics.setGlobalMeterProvider(new sdkMetrics.MeterProvider({ readers: [exporter] }));
    registerGcMetrics();
    registerGcMetrics();

    const entry = await collectGarbage();
    for (const callback of mockCallbacks) callback({ getEntries: () => [entry] });

    const { resourceMetrics } = await exporter.collect();
    const scraped = new PrometheusSerializer().serialize(resourceMetrics);
    const read = (series: string): number =>
      Number(new RegExp(`^${series}{kind="major".*} (\\S+)$`, 'm').exec(scraped)?.[1]);

    expect(read('nodejs_gc_duration_seconds_count')).toBe(1);
    expect(read('nodejs_gc_duration_seconds_sum')).toBeCloseTo(entry.duration / 1000, 9);
  });
});
