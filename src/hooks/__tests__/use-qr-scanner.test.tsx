/**
 * @jest-environment jsdom
 */

import { useQrScanner } from '@/hooks/use-qr-scanner';
import { act, render, screen } from '@testing-library/react';
import type React from 'react';

const Scanner: React.FC<{ onResult: (value: string) => boolean }> = ({ onResult }) => {
  const { state, videoReference } = useQrScanner(onResult);
  return (
    <>
      <video ref={videoReference} />
      <p>{state}</p>
    </>
  );
};

const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe('useQrScanner', () => {
  const stopTrack = jest.fn();
  let rejectPlay: (reason: unknown) => void = jest.fn();
  let resolvePlay: () => void = jest.fn();
  const onResult = jest.fn(() => true);

  beforeEach(() => {
    jest.useFakeTimers();
    stopTrack.mockClear();
    onResult.mockClear();
    (globalThis as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class {
      detect = (): Promise<{ rawValue: string }[]> => Promise.resolve([{ rawValue: 'code' }]);
    };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: stopTrack }] }),
      },
    });
    jest.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(
      () =>
        new Promise<void>((resolve, reject) => {
          resolvePlay = resolve;
          rejectPlay = reject;
        }),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    delete (globalThis as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
  });

  /** #2945: closing the scanner while the video starts made `play()` reject unhandled. */
  it('swallows the AbortError of a scanner closed while the video starts', async () => {
    const { unmount } = render(<Scanner onResult={onResult} />);
    await flush();

    unmount();
    rejectPlay(new DOMException('The operation was aborted.', 'AbortError'));
    await flush();
    jest.advanceTimersByTime(1000);

    expect(stopTrack).toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
  });

  it('starts no scan interval when the video plays after the scanner closed', async () => {
    const setIntervalSpy = jest.spyOn(globalThis, 'setInterval');
    const { unmount } = render(<Scanner onResult={onResult} />);
    await flush();

    unmount();
    resolvePlay();
    await flush();

    expect(setIntervalSpy).not.toHaveBeenCalled();
  });

  it('reports a video that cannot play as unsupported and releases the camera', async () => {
    render(<Scanner onResult={onResult} />);
    await flush();

    rejectPlay(new DOMException('Not allowed', 'NotAllowedError'));
    await flush();

    expect(screen.getByText('unsupported')).toBeTruthy();
    expect(stopTrack).toHaveBeenCalled();
  });
});
