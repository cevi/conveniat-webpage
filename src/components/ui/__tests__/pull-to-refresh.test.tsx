/**
 * @jest-environment jsdom
 */

import { PullToRefresh } from '@/components/ui/pull-to-refresh';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';

let isOnline = true;
const onlineSubscribers = new Set<() => void>();

jest.mock('@/hooks/use-online-status', () => ({
  useOnlineStatus: (): boolean => isOnline,
  onlineStatusStore: {
    getSnapshot: (): boolean => isOnline,
    subscribe: (callback: () => void): (() => void) => {
      onlineSubscribers.add(callback);
      return (): void => {
        onlineSubscribers.delete(callback);
      };
    },
  },
}));

jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));

const pull = (
  element: HTMLElement,
  { startY = 100, endY = 260, startX = 100, endX = 100, cancel = false } = {},
): void => {
  fireEvent.touchStart(element, { touches: [{ clientX: startX, clientY: startY }] });
  fireEvent.touchMove(element, { touches: [{ clientX: endX, clientY: endY }] });
  if (cancel) {
    fireEvent.touchCancel(element);
  } else {
    fireEvent.touchEnd(element);
  }
};

describe('PullToRefresh', () => {
  beforeEach(() => {
    isOnline = true;
    onlineSubscribers.clear();
    jest.useFakeTimers();
    Object.defineProperty(globalThis, 'scrollY', { configurable: true, value: 0 });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not refresh when pulled below the release threshold', () => {
    const onRefresh = jest.fn(() => Promise.resolve());
    render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Programm</div>
      </PullToRefresh>,
    );

    // 80 px finger drag * 0.45 damping = 36 px < 52 px default threshold
    pull(screen.getByText('Programm'), { startY: 100, endY: 180 });
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('refreshes when pulled past the threshold, sets aria-busy, and announces completion', async () => {
    let resolveRefresh!: () => void;
    const onRefresh = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRefresh = resolve;
        }),
    );
    const { container } = render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Programm</div>
      </PullToRefresh>,
    );

    pull(screen.getByText('Programm'), { startY: 100, endY: 260 });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getByText('Wird aktualisiert …')).toBeInTheDocument();

    await act(async () => {
      resolveRefresh();
      await Promise.resolve();
    });
    expect(screen.getByText('Aktualisiert')).toBeInTheDocument();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('ignores touches originating inside a portal rendered as a React child', () => {
    const onRefresh = jest.fn(() => Promise.resolve());
    render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Programm</div>
        {createPortal(<div data-testid="sheet-content">Filter</div>, document.body)}
      </PullToRefresh>,
    );

    pull(screen.getByTestId('sheet-content'), { startY: 100, endY: 260 });
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('does not refresh when the touch is cancelled', () => {
    const onRefresh = jest.fn(() => Promise.resolve());
    render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Programm</div>
      </PullToRefresh>,
    );

    pull(screen.getByText('Programm'), { startY: 100, endY: 260, cancel: true });
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('does not refresh on a horizontal swipe', () => {
    const onRefresh = jest.fn(() => Promise.resolve());
    render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Programm</div>
      </PullToRefresh>,
    );

    pull(screen.getByText('Programm'), { startX: 100, endX: 250, startY: 100, endY: 160 });
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('shows offline status without calling onRefresh while offline', async () => {
    isOnline = false;
    const onRefresh = jest.fn(() => Promise.resolve());
    render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Programm</div>
      </PullToRefresh>,
    );

    await act(async () => {
      pull(screen.getByText('Programm'), { startY: 100, endY: 260 });
      await Promise.resolve();
    });
    expect(onRefresh).not.toHaveBeenCalled();
    expect(screen.getByText('Offline – keine Aktualisierung möglich')).toBeInTheDocument();
  });

  it('shows a dismissible error banner and keeps children visible when refresh fails', async () => {
    const onRefresh = jest.fn(() => Promise.reject(new Error('network')));
    render(
      <PullToRefresh
        onRefresh={onRefresh}
        errorMessage="Das Programm konnte nicht aktualisiert werden."
      >
        <div>Programm</div>
      </PullToRefresh>,
    );

    await act(async () => {
      pull(screen.getByText('Programm'), { startY: 100, endY: 260 });
      await Promise.resolve();
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Das Programm konnte nicht aktualisiert werden.',
    );
    expect(screen.getByText('Programm')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hinweis schliessen' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
