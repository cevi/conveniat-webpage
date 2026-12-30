/**
 * @jest-environment jsdom
 */

import { useQueryState } from '@/hooks/use-query-state';
import { act, render, renderHook } from '@testing-library/react';
import type React from 'react';
import { Activity, useState } from 'react';

describe('useQueryState', () => {
  beforeEach(() => {
    globalThis.history.replaceState({}, '', '/app/map');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('leaves the address alone when nothing is selected', () => {
    // a write here cancels a navigation the user started meanwhile
    const replaceState = jest.spyOn(globalThis.history, 'replaceState');
    const pushState = jest.spyOn(globalThis.history, 'pushState');

    renderHook(() => useQueryState('locationId', undefined, jest.fn()));

    expect(replaceState).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
  });

  it('adds a history entry when something is selected', () => {
    const pushState = jest.spyOn(globalThis.history, 'pushState');

    renderHook(() => useQueryState('locationId', 'place-1', jest.fn()));

    expect(pushState).toHaveBeenCalledWith({}, '', 'http://localhost/app/map?locationId=place-1');
  });

  describe('on a page Next.js kept and shows again', () => {
    let select: (value: string | undefined) => void;
    const Page: React.FC = () => {
      const [value, setValue] = useState<string | undefined>();
      select = setValue;
      useQueryState('locationId', value, setValue);
      return <p>{value ?? 'nothing'}</p>;
    };
    const page = (mode: 'visible' | 'hidden'): React.JSX.Element => (
      <Activity mode={mode}>
        <Page />
      </Activity>
    );

    it.each([['nothing'], ['place-1']])(
      'follows the link without a second history entry when %s was open',
      (openBefore) => {
        const { container, rerender } = render(page('visible'));
        if (openBefore !== 'nothing') act(() => select(openBefore));
        rerender(page('hidden'));

        globalThis.history.pushState({}, '', '/app/map?locationId=place-2');
        const entries = globalThis.history.length;
        const replaceState = jest.spyOn(globalThis.history, 'replaceState');
        rerender(page('visible'));

        expect(container.textContent).toBe('place-2');
        expect(globalThis.location.search).toBe('?locationId=place-2');
        expect(globalThis.history.length).toBe(entries);
        expect(replaceState).not.toHaveBeenCalled();
      },
    );

    it('names the place that is still open without a second history entry', () => {
      const { rerender } = render(page('visible'));
      act(() => select('place-1'));
      rerender(page('hidden'));

      globalThis.history.pushState({}, '', '/app/map');
      const entries = globalThis.history.length;
      rerender(page('visible'));

      expect(globalThis.location.search).toBe('?locationId=place-1');
      expect(globalThis.history.length).toBe(entries);
    });

    it('still adds an entry for a place chosen after that', () => {
      const { rerender } = render(page('visible'));
      rerender(page('hidden'));
      rerender(page('visible'));
      const entries = globalThis.history.length;

      act(() => select('place-1'));

      expect(globalThis.history.length).toBe(entries + 1);
    });
  });
});
