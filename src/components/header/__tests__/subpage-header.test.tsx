/**
 * @jest-environment jsdom
 */
import { HideHeaderProvider } from '@/components/header/hide-header-context';
import { SubpageHeader } from '@/components/header/subpage-header';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

const mockRouter = { back: jest.fn(), replace: jest.fn() };
jest.mock('next/navigation', () => ({ useRouter: (): typeof mockRouter => mockRouter }));

/** `entry` is the address the browser loaded, before any navigation inside the app. */
const goBackAfterEntryAt = (entry: string): void => {
  performance.getEntriesByType = (): PerformanceEntryList =>
    [{ name: new URL(entry, location.origin).href }] as PerformanceEntryList;
  globalThis.history.replaceState({}, '', '/app/settings/push');
  render(
    <HideHeaderProvider>
      <SubpageHeader title="Push" locale="de" fallbackHref="/app/settings" />
    </HideHeaderProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
};

describe('the way back of a subpage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('leads to where the user came from', () => {
    goBackAfterEntryAt('/app/dashboard');

    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('leads to the page above when this one was opened directly', () => {
    goBackAfterEntryAt('/app/settings/push');

    expect(mockRouter.replace).toHaveBeenCalledWith('/app/settings');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
});
