/**
 * @jest-environment jsdom
 */

import {
  CHAT_HIDE_UNDO_MS,
  useHideChatWithUndo,
} from '@/features/chat/hooks/use-hide-chat-with-undo';
import { act, renderHook } from '@testing-library/react';

const mutate = jest.fn();
const push = jest.fn();
jest.mock('@/features/chat/hooks/use-hide-chat-mutation', () => ({
  useHideChatMutation: (): { mutate: jest.Mock } => ({ mutate }),
}));
jest.mock('next/navigation', () => ({ useRouter: (): { push: jest.Mock } => ({ push }) }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  globalThis.history.replaceState(undefined, '', '/app/chat');
});
afterEach(() => {
  jest.useRealTimers();
});

describe('useHideChatWithUndo', () => {
  it('tells the server at once and offers the undo for a moment', () => {
    const { result } = renderHook(() => useHideChatWithUndo());

    act(() => result.current.hideChat('a'));
    expect(mutate).toHaveBeenCalledWith({ chatId: 'a', hidden: true }, expect.anything());
    expect(result.current.undoableChatId).toBe('a');

    act(() => jest.advanceTimersByTime(CHAT_HIDE_UNDO_MS - 1));
    expect(result.current.undoableChatId).toBe('a');
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.undoableChatId).toBeUndefined();
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('shows the chat again on undo', () => {
    const { result } = renderHook(() => useHideChatWithUndo());

    act(() => result.current.hideChat('a'));
    act(() => result.current.undo());

    expect(mutate).toHaveBeenLastCalledWith({ chatId: 'a', hidden: false });
    expect(result.current.undoableChatId).toBeUndefined();
  });

  it('stops the time while the undo is held and gives the full time again once let go', () => {
    const { result } = renderHook(() => useHideChatWithUndo());

    act(() => result.current.hideChat('a'));
    act(() => jest.advanceTimersByTime(CHAT_HIDE_UNDO_MS - 1000));
    act(() => result.current.hold(true));
    act(() => jest.advanceTimersByTime(CHAT_HIDE_UNDO_MS * 3));
    expect(result.current.undoableChatId).toBe('a');

    act(() => result.current.hold(false));
    act(() => jest.advanceTimersByTime(CHAT_HIDE_UNDO_MS - 1));
    expect(result.current.undoableChatId).toBe('a');
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.undoableChatId).toBeUndefined();
  });

  it('offers no undo for a hide the server refused', () => {
    const { result } = renderHook(() => useHideChatWithUndo());

    act(() => result.current.hideChat('a'));
    const [[, { onError }]] = mutate.mock.calls as [[unknown, { onError: () => void }]];
    act(() => onError());

    expect(result.current.undoableChatId).toBeUndefined();
  });

  it.each([
    ['leaves the open chat when it is hidden', '/app/chat/a/details', 1],
    ['stays on another chat open beside the list', '/app/chat/b', 0],
  ])('%s', (_, pathname, navigations) => {
    globalThis.history.replaceState(undefined, '', pathname);
    const { result } = renderHook(() => useHideChatWithUndo());

    act(() => result.current.hideChat('a'));

    expect(push).toHaveBeenCalledTimes(navigations);
    if (navigations > 0) expect(push).toHaveBeenCalledWith('/app/chat');
  });
});
