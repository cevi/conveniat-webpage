import { defineHistogram } from '@/lib/telemetry/metrics';
import {
  constants,
  type NodeGCPerformanceDetail,
  type PerformanceEntry,
  PerformanceObserver,
} from 'node:perf_hooks';

/**
 * Garbage collection pauses, one of the reasons an event loop stalls.
 *
 * The event loop delay gauges in `@/lib/event-loop-metrics` say that a replica stood still, not
 * why. V8 stops JavaScript for a part of every collection, and a `major` one over a large heap can
 * take 100 ms, which every timer and socket of the process then waits for. With the pauses measured,
 * a stall is either one of them or somebody's synchronous code.
 *
 * Exported through the Prometheus exporter in `src/tracing.ts` (`:9464`).
 */

type GcKind = 'minor' | 'major' | 'incremental' | 'weakcb';

const GC_KINDS = new Map<number | undefined, GcKind>([
  [constants.NODE_PERFORMANCE_GC_MINOR, 'minor'],
  [constants.NODE_PERFORMANCE_GC_MAJOR, 'major'],
  [constants.NODE_PERFORMANCE_GC_INCREMENTAL, 'incremental'],
  [constants.NODE_PERFORMANCE_GC_WEAKCB, 'weakcb'],
]);

const gcDuration = defineHistogram<{ kind: GcKind }>({
  scope: 'runtime-gc',
  name: 'nodejs_gc_duration_seconds',
  description: 'Time the process stood still for a garbage collection, by its kind',
  // A minor collection takes about a millisecond, a major one up to some hundred.
  buckets: [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
});

let registered = false;

/**
 * Starts measuring garbage collection pauses. Later calls do nothing.
 */
export const registerGcMetrics = (): void => {
  if (registered) return;
  registered = true;

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      // `@types/node` does not declare the `detail` of a `gc` entry.
      const { detail } = entry as PerformanceEntry & { detail?: NodeGCPerformanceDetail };
      const kind = GC_KINDS.get(detail?.kind);
      if (kind !== undefined) gcDuration.record(entry.duration / 1000, { kind });
    }
  }).observe({ entryTypes: ['gc'] });
};
