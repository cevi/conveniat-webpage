import { TestEnvironment } from 'jest-environment-node';

const startInterval = globalThis.setInterval;

/**
 * Gives a test the real `payload` package as `globalThis.realPayload`, and any other package
 * through `globalThis.importNatively(name)`, which then shares that same Payload. Payload and
 * most of its dependencies ship ESM only, which Jest's own module loader cannot read; an
 * environment runs outside of that loader, so Node.js loads the package natively and nothing is
 * transformed.
 */
export default class PayloadEnvironment extends TestEnvironment {
  /** Loads Payload before the test file runs. */
  override async setup(): Promise<void> {
    await super.setup();
    // `mcp-handler` never stops the interval it cleans up with, which would keep Jest running.
    globalThis.setInterval = ((...args: Parameters<typeof startInterval>) =>
      startInterval(...args).unref()) as typeof startInterval;
    this.global['realPayload'] = await import('payload');
    this.global['importNatively'] = (name: string): Promise<unknown> => import(name);
  }

  /** Gives Jest its own timer back. */
  override async teardown(): Promise<void> {
    globalThis.setInterval = startInterval;
    await super.teardown();
  }
}
