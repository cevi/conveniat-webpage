/**
 * @jest-environment jsdom
 */
import {
  formOfTab,
  formTab,
  useTabInAddress,
} from '@/features/hof-dashboard/hooks/use-tab-in-address';
import { act, renderHook } from '@testing-library/react';

const TABS = ['overview', 'program', 'material'] as const;

/** Goes one entry back and waits for the popstate jsdom dispatches asynchronously. */
const goBack = async (): Promise<void> => {
  const popped = new Promise((resolve) =>
    globalThis.addEventListener('popstate', resolve, { once: true }),
  );
  globalThis.history.back();
  await popped;
};

describe('useTabInAddress', () => {
  beforeEach(() => {
    globalThis.history.replaceState(undefined, '', '/hof-dashboard');
  });

  it('opens the tab the address names', () => {
    globalThis.history.replaceState(undefined, '', '/hof-dashboard#material');
    const { result } = renderHook(() => useTabInAddress(TABS, 'overview'));
    expect(result.current.tab).toBe('material');
  });

  it('returns to the overview on back after switching to a tab', async () => {
    const { result } = renderHook(() => useTabInAddress(TABS, 'overview'));
    const lengthBefore = globalThis.history.length;

    act(() => result.current.select('program'));
    expect(globalThis.location.hash).toBe('#program');
    expect(globalThis.history.length).toBe(lengthBefore + 1);

    await act(goBack);
    expect(globalThis.location.hash).toBe('');
    expect(result.current.tab).toBe('overview');
  });

  it('returns to the overview on back after moving on between tabs', async () => {
    const { result } = renderHook(() => useTabInAddress(TABS, 'overview'));

    act(() => result.current.select('program'));
    const lengthOnFirstTab = globalThis.history.length;
    act(() => result.current.select('material'));
    expect(globalThis.location.hash).toBe('#material');
    expect(globalThis.history.length).toBe(lengthOnFirstTab);

    await act(goBack);
    expect(result.current.tab).toBe('overview');
  });

  it('adds no entry when the open tab is chosen again', () => {
    const { result } = renderHook(() => useTabInAddress(TABS, 'overview'));
    const lengthBefore = globalThis.history.length;
    act(() => result.current.select('overview'));
    expect(globalThis.history.length).toBe(lengthBefore);
  });

  it('returns from a form to the list it was opened from', async () => {
    const { result } = renderHook(() => useTabInAddress(TABS, 'overview'));
    act(() => result.current.select('program'));
    const lengthOnList = globalThis.history.length;

    act(() => result.current.select(formTab('a')));
    // from form to form is no step of its own
    act(() => result.current.select(formTab('b')));
    expect(globalThis.history.length).toBe(lengthOnList + 1);
    expect(formOfTab(result.current.tab)).toBe('b');

    const popped = new Promise((resolve) =>
      globalThis.addEventListener('popstate', resolve, { once: true }),
    );
    await act(async () => {
      result.current.back('overview');
      await popped;
    });
    expect(result.current.tab).toBe('program');
  });

  it('opens a form the address names, and leaves it for the list it belongs to', () => {
    globalThis.history.replaceState(undefined, '', '/hof-dashboard#form/a');
    const { result } = renderHook(() => useTabInAddress(TABS, 'overview'));
    expect(formOfTab(result.current.tab)).toBe('a');

    const lengthBefore = globalThis.history.length;
    act(() => result.current.back('overview'));
    expect(result.current.tab).toBe('overview');
    expect(globalThis.history.length).toBe(lengthBefore);
  });

  it('names a tab more precisely without a step back', () => {
    globalThis.history.replaceState(undefined, '', '/hof-dashboard#material');
    const { result } = renderHook(() => useTabInAddress(TABS, 'overview'));
    const lengthBefore = globalThis.history.length;
    act(() => result.current.replace(formTab('a')));
    expect(globalThis.location.hash).toBe('#form/a');
    expect(globalThis.history.length).toBe(lengthBefore);
  });

  it('returns to the first tab without another entry of it', async () => {
    const { result } = renderHook(() => useTabInAddress(TABS, 'overview'));
    act(() => result.current.select('program'));
    const lengthOnTab = globalThis.history.length;
    const popped = new Promise((resolve) =>
      globalThis.addEventListener('popstate', resolve, { once: true }),
    );
    await act(async () => {
      result.current.select('overview');
      await popped;
    });
    expect(result.current.tab).toBe('overview');
    act(() => result.current.select('program'));
    expect(globalThis.history.length).toBe(lengthOnTab);
  });
});
