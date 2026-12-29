/**
 * @jest-environment jsdom
 */
import { OfflineContentEntrypointComponent } from '@/features/onboarding/components/offline-content-component';
import { createTestTrpc } from '@/trpc/test-trpc';
import type { Locale } from '@/types/types';
import { registerServiceWorker } from '@/utils/service-worker-utils';
import { act, fireEvent, render, screen } from '@testing-library/react';

jest.mock('next/navigation', () => ({
  useRouter: (): { prefetch: jest.Mock } => ({ prefetch: jest.fn() }),
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/lib/chat-sync', () => ({ syncAllOfflineData: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/utils/service-worker-utils', () => ({ registerServiceWorker: jest.fn() }));

/** A browser whose worker is still being installed, until `start` is called. */
const installWorker = (): { start: () => Promise<void> } => {
  let start: ((registration: object) => void) | undefined;
  const container = Object.assign(new EventTarget(), {
    controller: null as object | null,
    ready: new Promise<object>((resolve) => {
      start = resolve;
    }),
  });
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
  jest.mocked(registerServiceWorker).mockResolvedValue({
    installing: new EventTarget(),
  } as unknown as ServiceWorkerRegistration);
  return {
    start: () =>
      act(async () => {
        container.controller = { postMessage: jest.fn() };
        start?.({ active: container.controller });
        await jest.advanceTimersByTimeAsync(0);
      }),
  };
};

const wait = (ms: number): Promise<void> =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

const renderStep = (locale: Locale = 'de'): { callback: jest.Mock; onPostpone: jest.Mock } => {
  const callback = jest.fn();
  const onPostpone = jest.fn();
  render(
    <OfflineContentEntrypointComponent
      callback={callback}
      onPostpone={onPostpone}
      locale={locale}
    />,
    { wrapper: createTestTrpc().wrapper },
  );
  return { callback, onPostpone };
};

const goOn = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Nicht jetzt' }));
};

/**
 * On the first start the service worker downloads the app shell before it runs. On a slow
 * connection that takes much longer than the user needs to reach this step.
 */
describe('the download step while the service worker starts', () => {
  const originalCaches = globalThis.caches;

  beforeEach(() => {
    jest.useFakeTimers();
    globalThis.caches = {
      open: () => Promise.resolve({ match: () => Promise.resolve() }),
    } as unknown as CacheStorage;
  });

  afterEach(() => {
    jest.useRealTimers();
    Reflect.deleteProperty(navigator, 'serviceWorker');
    globalThis.caches = originalCaches;
  });

  it.each([
    ['de', 'Wird vorbereitet...', 'Herunterladen'],
    ['fr', 'Préparation...', 'Télécharger'],
    ['en', 'Getting ready...', 'Download'],
  ] as const)('waits and then offers the download (%s)', async (locale, preparing, download) => {
    const worker = installWorker();
    renderStep(locale);

    await wait(35_000);
    expect(screen.getByRole('button', { name: preparing })).toHaveProperty('disabled', true);

    await worker.start();
    expect(screen.getByRole('button', { name: download })).toHaveProperty('disabled', false);
  });

  it('does not take going on for an answer while there is nothing to offer', async () => {
    installWorker();
    const { callback, onPostpone } = renderStep();
    await wait(5000);

    goOn();

    expect(onPostpone).toHaveBeenCalledTimes(1);
    expect(callback).not.toHaveBeenCalled();
  });

  it('takes "Nicht jetzt" for an answer once the download was offered', async () => {
    const worker = installWorker();
    const { callback, onPostpone } = renderStep();
    await worker.start();

    goOn();

    expect(callback).toHaveBeenCalledTimes(1);
    expect(onPostpone).not.toHaveBeenCalled();
  });

  it('says so when the worker never starts, and asks again another time', async () => {
    installWorker();
    const { callback, onPostpone } = renderStep();

    await wait(120_000);
    expect(screen.getByText('Der Offline-Modus ist derzeit nicht verfügbar.')).toBeTruthy();

    goOn();
    expect(onPostpone).toHaveBeenCalledTimes(1);
    expect(callback).not.toHaveBeenCalled();
  });

  it('says so at once when the connection dropped while the app shell was loading', async () => {
    installWorker();
    const installing = Object.assign(new EventTarget(), { state: 'installing' });
    jest
      .mocked(registerServiceWorker)
      .mockResolvedValue({ installing } as unknown as ServiceWorkerRegistration);
    renderStep();
    await wait(5000);
    expect(screen.getByRole('button', { name: 'Wird vorbereitet...' })).toBeTruthy();

    installing.state = 'redundant';
    installing.dispatchEvent(new Event('statechange'));
    await wait(0);

    expect(screen.getByText('Der Offline-Modus ist derzeit nicht verfügbar.')).toBeTruthy();
  });

  it('says so when the worker was dropped before its registration was handed over', async () => {
    installWorker();
    const dropped = { installing: null, waiting: null, active: null };
    jest
      .mocked(registerServiceWorker)
      .mockResolvedValue(dropped as unknown as ServiceWorkerRegistration);
    renderStep();

    await wait(0);

    expect(screen.getByText('Der Offline-Modus ist derzeit nicht verfügbar.')).toBeTruthy();
  });

  it('says so at once when the browser refuses the worker', async () => {
    installWorker();
    jest
      .mocked(registerServiceWorker)
      .mockImplementation(() => Promise.resolve() as Promise<undefined>);
    renderStep();

    await wait(0);

    expect(screen.getByText('Der Offline-Modus ist derzeit nicht verfügbar.')).toBeTruthy();
  });

  it('says so once in a browser without service workers', async () => {
    const { callback } = renderStep();

    await wait(0);
    expect(screen.getByText('Der Offline-Modus ist derzeit nicht verfügbar.')).toBeTruthy();

    goOn();
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
