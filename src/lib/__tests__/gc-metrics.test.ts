import { registerGcMetrics } from '@/lib/gc-metrics';
import { metrics } from '@opentelemetry/api';
import { PrometheusExporter, PrometheusSerializer } from '@opentelemetry/exporter-prometheus';
import * as sdkMetrics from '@opentelemetry/sdk-metrics';
import { setTimeout as sleep } from 'node:timers/promises';
import v8 from 'node:v8';
import vm from 'node:vm';

describe('registerGcMetrics', () => {
  afterAll(() => {
    metrics.disable();
  });

  it('measures each collection once, by its kind and in seconds', async () => {
    const exporter = new PrometheusExporter({ preventServerStart: true });
    metrics.setGlobalMeterProvider(new sdkMetrics.MeterProvider({ readers: [exporter] }));
    registerGcMetrics();
    registerGcMetrics();

    v8.setFlagsFromString('--expose-gc');
    const collectGarbage = vm.runInNewContext('gc') as () => void;
    const started = performance.now();
    collectGarbage();
    const elapsedSeconds = (performance.now() - started) / 1000;
    await sleep(50);

    const { resourceMetrics } = await exporter.collect();
    const scraped = new PrometheusSerializer().serialize(resourceMetrics);
    const read = (series: string): number =>
      Number(new RegExp(`^${series}{kind="major".*} (\\S+)$`, 'm').exec(scraped)?.[1]);

    expect(read('nodejs_gc_duration_seconds_count')).toBe(1);
    expect(read('nodejs_gc_duration_seconds_sum')).toBeGreaterThan(0);
    expect(read('nodejs_gc_duration_seconds_sum')).toBeLessThanOrEqual(elapsedSeconds);
  });
});
