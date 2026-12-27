import { TestEnvironment } from 'jest-environment-node';

const startInterval = globalThis.setInterval;

/**
 * Gives a test the real `payload` package as `globalThis.realPayload`. Payload and most of its
 * dependencies ship ESM only, which Jest's own module loader cannot read; an environment runs
 * outside of that loader, so Node.js loads the package natively and nothing is transformed.
 *
 * Further packages a test names in `@jest-environment-options {"packages": [...]}` are in
 * `globalThis.realPackages`, keyed by their name.
 */
export default class PayloadEnvironment extends TestEnvironment {
  private readonly packages: string[];

  constructor(...[config, context]: ConstructorParameters<typeof TestEnvironment>) {
    super(config, context);
    const { packages } = config.projectConfig.testEnvironmentOptions;
    this.packages = Array.isArray(packages) ? packages.map(String) : [];
  }

  /** Loads the packages before the test file runs. */
  override async setup(): Promise<void> {
    await super.setup();
    // `mcp-handler` never stops the interval it cleans up with, which would keep Jest running.
    globalThis.setInterval = ((...args: Parameters<typeof startInterval>) =>
      startInterval(...args).unref()) as typeof startInterval;
    this.global['realPayload'] = await import('payload');
    this.global['realPackages'] = Object.fromEntries(
      await Promise.all(
        this.packages.map(async (name) => [name, (await import(name)) as unknown] as const),
      ),
    );
  }

  /** Gives Jest its own timer back. */
  override async teardown(): Promise<void> {
    globalThis.setInterval = startInterval;
    await super.teardown();
  }
}
