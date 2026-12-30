/** @jest-environment jsdom */

import { useAnimation } from '@/features/concepts/hooks/use-animation';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@/hooks/use-is-on-screen', () => ({ useIsOnScreen: (): boolean => true }));

const FRAME_COUNT = 5;
const FRAME_MS = 200;
const drawn: unknown[] = [];

class FakeImageDecoder {
  public completed = Promise.resolve();
  public tracks = { selectedTrack: { frameCount: FRAME_COUNT } };
  public decode({ frameIndex }: { frameIndex: number }): Promise<unknown> {
    const image = { frameIndex, duration: FRAME_MS * 1000, close: (): void => {} };
    return Promise.resolve({ image });
  }
  public close(): void {}
}

const Picture: React.FC = () => {
  const { image, canvas, isImageMoving, isCovered, isPlaying, toggle } = useAnimation('/gif', true);
  return (
    <>
      <img ref={image} alt="" />
      <canvas ref={canvas} />
      <output>{JSON.stringify({ isImageMoving, isCovered })}</output>
      <button onClick={() => void toggle()}>{isPlaying ? 'pause' : 'play'}</button>
    </>
  );
};

const pass = (ms: number): Promise<void> =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const click = async (): Promise<void> => {
  fireEvent.click(screen.getByRole('button'));
  await pass(0);
};
const shownFrame = (): unknown => (drawn.at(-1) as { frameIndex: number } | undefined)?.frameIndex;
const state = (): string | null => screen.getByRole('status').textContent;
const setReducedMotion = (matches: boolean): void => {
  globalThis.matchMedia = ((): unknown => ({
    matches,
    addEventListener: (): void => {},
    removeEventListener: (): void => {},
  })) as unknown as typeof globalThis.matchMedia;
};

beforeEach(() => {
  jest.useFakeTimers();
  drawn.length = 0;
  setReducedMotion(false);
  HTMLCanvasElement.prototype.getContext = (() => ({
    transferFromImageBitmap: (bitmap: unknown): void => void drawn.push(bitmap),
  })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  globalThis.fetch = (() =>
    Promise.resolve({ ok: true, body: {}, headers: new Headers() })) as unknown as typeof fetch;
  // the copy of a picture is the picture itself, so a test knows which one is on show
  globalThis.createImageBitmap = ((picture: unknown) =>
    Promise.resolve(picture)) as unknown as typeof createImageBitmap;
  Object.assign(globalThis, { ImageDecoder: FakeImageDecoder });
});
afterEach(() => {
  jest.useRealTimers();
  Reflect.deleteProperty(globalThis, 'ImageDecoder');
});

describe('a GIF of a concept page', () => {
  it('stops on the frame it shows and goes on from there', async () => {
    render(<Picture />);
    await pass(2.5 * FRAME_MS);
    expect(shownFrame()).toBe(2);

    await click();
    await pass(10 * FRAME_MS);
    expect(shownFrame()).toBe(2);
    expect(screen.getByRole('button').textContent).toBe('play');

    await click();
    expect(shownFrame()).toBe(3);
    await pass(2 * FRAME_MS);
    expect(shownFrame()).toBe(0);
  });

  it('waits for the button when somebody asked for less motion', async () => {
    setReducedMotion(true);
    render(<Picture />);
    await pass(5 * FRAME_MS);
    expect(drawn).toHaveLength(0);

    await click();
    await pass(FRAME_MS);
    expect(shownFrame()).toBe(1);
  });

  it('covers the moving image with a copy where the browser cannot decode it', async () => {
    Reflect.deleteProperty(globalThis, 'ImageDecoder');
    render(<Picture />);
    expect(state()).toBe('{"isImageMoving":true,"isCovered":false}');

    await click();
    expect(drawn).toEqual([document.querySelector('img')]);
    expect(state()).toBe('{"isImageMoving":true,"isCovered":true}');

    await click();
    expect(state()).toBe('{"isImageMoving":true,"isCovered":false}');
  });
});
