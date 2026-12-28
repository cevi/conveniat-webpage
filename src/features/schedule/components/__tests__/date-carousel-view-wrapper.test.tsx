/**
 * @jest-environment jsdom
 */

import { DateCarouselViewWrapper } from '@/features/schedule/components/date-carousel-view-wrapper';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));

const noop = (): void => {};

jest.mock('@/hooks/use-online-status', () => ({
  useOnlineStatus: (): boolean => true,
  onlineStatusStore: {
    getSnapshot: (): boolean => true,
    subscribe: (): (() => void) => noop,
  },
}));

const dates = [26, 27, 28].map((day) => new Date(Date.UTC(2027, 6, day, 12)));

beforeAll(() => {
  Object.assign(HTMLElement.prototype, { scrollTo: jest.fn(), scrollBy: jest.fn() });
  Object.defineProperty(globalThis, 'scrollY', { configurable: true, value: 0 });
});

describe('DateCarouselViewWrapper', () => {
  it('wraps only day content below the day strip when onRefresh is provided', () => {
    const onRefresh = jest.fn(() => Promise.resolve());
    const { container } = render(
      <DateCarouselViewWrapper
        allDates={dates}
        currentDate={dates[1] as Date}
        locale="de"
        onDateSelect={jest.fn()}
        onRefresh={onRefresh}
      >
        <div>Tagesinhalt</div>
      </DateCarouselViewWrapper>,
    );

    const pullRoot = container.querySelector('[data-pull-to-refresh]');
    expect(pullRoot).not.toBeNull();
    expect(pullRoot?.contains(screen.getByText('27'))).toBe(false);
    expect(pullRoot?.contains(screen.getByText('Tagesinhalt'))).toBe(true);

    const content = screen.getByText('Tagesinhalt');
    fireEvent.touchStart(content, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(content, { touches: [{ clientX: 100, clientY: 260 }] });
    fireEvent.touchEnd(content);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('omits pull-to-refresh when onRefresh is not provided', () => {
    const { container } = render(
      <DateCarouselViewWrapper
        allDates={dates}
        currentDate={dates[1] as Date}
        locale="de"
        onDateSelect={jest.fn()}
      >
        <div>Schichten</div>
      </DateCarouselViewWrapper>,
    );

    expect(container.querySelector('[data-pull-to-refresh]')).toBeNull();
  });
});
