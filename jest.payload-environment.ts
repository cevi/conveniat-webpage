import { TestEnvironment } from 'jest-environment-node';

/**
 * Gives a test the real `payload` package as `globalThis.realPayload`. Payload and most of its
 * dependencies ship ESM only, which Jest's own module loader cannot read; an environment runs
 * outside of that loader, so Node.js loads the package natively and nothing is transformed.
 */
export default class PayloadEnvironment extends TestEnvironment {
  /** Loads Payload before the test file runs. */
  override async setup(): Promise<void> {
    await super.setup();
    this.global['realPayload'] = await import('payload');
  }
}
