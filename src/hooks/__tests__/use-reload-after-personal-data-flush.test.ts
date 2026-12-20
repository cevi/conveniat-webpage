/**
 * @jest-environment jsdom
 */
import { useReloadAfterPersonalDataFlush } from '@/hooks/use-reload-after-personal-data-flush';
import { flushPersonalData } from '@/lib/flush-personal-data';
import { reloadLocation } from '@/utils/assign-location';
import { renderHook } from '@testing-library/react';

jest.mock('@/lib/tanstack-db', () => ({
  starsCollection: { state: new Map(), delete: jest.fn() },
  userPreferencesCollection: { state: new Map(), delete: jest.fn() },
}));

jest.mock('@/utils/assign-location', () => ({
  reloadLocation: jest.fn(),
}));

const reload = jest.mocked(reloadLocation);

const showPage = (persisted: boolean): void => {
  const event = new Event('pageshow') as PageTransitionEvent;
  Object.defineProperty(event, 'persisted', { value: persisted });
  globalThis.dispatchEvent(event);
};

describe('useReloadAfterPersonalDataFlush', () => {
  beforeEach(() => {
    localStorage.clear();
    reload.mockClear();
    document.documentElement.style.visibility = '';
  });

  it('reloads a page restored from the back/forward cache after a logout', () => {
    renderHook(() => useReloadAfterPersonalDataFlush());

    flushPersonalData({ clearCachedPages: true });
    showPage(true);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.visibility).toBe('hidden');
  });

  it('keeps a restored page when nothing was flushed since it loaded', () => {
    flushPersonalData();
    renderHook(() => useReloadAfterPersonalDataFlush());

    showPage(true);

    expect(reload).not.toHaveBeenCalled();
  });

  it('ignores an ordinary page load', () => {
    renderHook(() => useReloadAfterPersonalDataFlush());

    flushPersonalData();
    showPage(false);

    expect(reload).not.toHaveBeenCalled();
  });
});
