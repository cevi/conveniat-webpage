import { context } from '@opentelemetry/api';
import { AsyncLocalStorage } from 'node:async_hooks';

/** Runs a function in the async context this module was loaded in, which is outside any render. */
const runInModuleContext = AsyncLocalStorage.snapshot();

/**
 * Runs server code that reads the clock outside the render that calls it.
 *
 * Next.js aborts a prerender in which anything reads `Date.now()`, and it looks the render up in
 * the async context. The caller awaits the result in its own context as usual. The OpenTelemetry
 * context is carried over, so the active span stays the same.
 *
 * Import it only from modules that load when the server starts.
 *
 * @param run the function to run
 * @returns what the function returns
 */
export const runOutsideRender = <Result>(run: () => Result): Result => {
  const active = context.active();
  return runInModuleContext(() => context.with(active, run));
};
