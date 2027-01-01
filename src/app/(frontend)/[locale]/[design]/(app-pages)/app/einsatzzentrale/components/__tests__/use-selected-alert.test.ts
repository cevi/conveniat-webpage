/**
 * @jest-environment jsdom
 */

import { useSelectedAlert } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/einsatzzentrale/components/use-selected-alert';
import { act, renderHook } from '@testing-library/react';

const back = jest.spyOn(globalThis.history, 'back').mockImplementation(() => {});

beforeEach(() => {
  back.mockClear();
  globalThis.history.replaceState({}, '', '/app/einsatzzentrale');
});

describe('the open alert of the Einsatzzentrale', () => {
  it('goes back to the list it was opened from, also after switching alerts', () => {
    const { result } = renderHook(() => useSelectedAlert());
    act(() => result.current.select('alert-1'));
    act(() => result.current.select('alert-2'));
    expect(result.current.selectedId).toBe('alert-2');

    act(() => result.current.leave());
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('stays in the console when an alert opened from a link is switched and left', () => {
    globalThis.history.replaceState({}, '', '/app/einsatzzentrale?selectedChatId=alert-1');
    const { result } = renderHook(() => useSelectedAlert());
    act(() => result.current.select('alert-2'));

    act(() => result.current.leave());
    expect(back).not.toHaveBeenCalled();
    expect(result.current.selectedId).toBeUndefined();
    expect(globalThis.location.pathname).toBe('/app/einsatzzentrale');
  });
});
