'use client';

import { useIsOnScreen } from '@/hooks/use-is-on-screen';
import type React from 'react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** How long a frame without a duration of its own shows, as browsers do it for a GIF. */
const DEFAULT_FRAME_MS = 100;

const onReducedMotion = (onChange: () => void): (() => void) => {
  const query = globalThis.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

// what a browser can decode does not change
const unsubscribe = (): void => {};
const subscribe = (): (() => void) => unsubscribe;
const canDecode = (): boolean => 'ImageDecoder' in globalThis;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** What a frame, or an image at this moment, looks like, no larger than the canvas shows it. */
const toBitmap = (
  picture: VideoFrame | HTMLImageElement,
  { width, clientWidth }: HTMLCanvasElement,
): Promise<ImageBitmap> => {
  const shown = Math.round(clientWidth * globalThis.devicePixelRatio);
  return createImageBitmap(picture, shown > 0 && shown < width ? { resizeWidth: shown } : {});
};

/** Hands the bitmap over without a copy, which a slow phone would notice at every frame. */
const show = (canvas: HTMLCanvasElement, bitmap: ImageBitmap): void =>
  canvas.getContext('bitmaprenderer')?.transferFromImageBitmap(bitmap);

const openAnimation = async (url: string): Promise<ImageDecoder> => {
  const { ok, body, headers } = await fetch(url);
  if (!ok || body === null) throw new Error('The animation did not load');
  const decoder = new ImageDecoder({ data: body, type: headers.get('Content-Type') ?? '' });
  await decoder.completed;
  return decoder;
};

/** Copies what an image shows, in Safari the frame of this moment and elsewhere the first one. */
const copyFrame = async (canvas: HTMLCanvasElement, image: HTMLImageElement): Promise<boolean> => {
  try {
    show(canvas, await toBitmap(image, canvas));
    return true;
  } catch {
    return false;
  }
};

interface Animation {
  image: React.RefObject<HTMLImageElement | null>;
  canvas: React.RefObject<HTMLCanvasElement | null>;
  /** whether the image itself has to move, or shows the first frame below the canvas */
  isImageMoving: boolean;
  /** whether the canvas has a frame and lies over the image */
  isCovered: boolean;
  isPlaying: boolean;
  toggle: () => Promise<void>;
}

/**
 * Plays an animated picture on a canvas over its first frame, because no browser can stop an
 * `<img>` on the frame it shows. A pause keeps the frame, and playing goes on from there. Until
 * somebody says so it plays, unless they asked their device for less motion.
 *
 * Without `ImageDecoder` (Safari before 27.3) the image moves by itself and a pause covers it with a
 * copy of its frame. It moves on below, so playing skips as much as the pause was long.
 */
export const useAnimation = (url: string, isAnimated: boolean): Animation => {
  const image = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const decoder = useRef<Promise<ImageDecoder>>(undefined);
  const nextFrame = useRef(0);
  const [isCovered, setIsCovered] = useState(false);
  const [choice, setChoice] = useState<boolean>();
  const isReduced = useSyncExternalStore(
    onReducedMotion,
    () => globalThis.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const hasPlayer = useSyncExternalStore(subscribe, canDecode, () => true);
  const isPlaying = choice ?? !isReduced;
  const isRunning = useIsOnScreen(image) && hasPlayer && isPlaying && isAnimated;

  useEffect(() => {
    if (!isRunning) return;
    const stop = new AbortController();
    const isStopped = (): boolean => stop.signal.aborted;
    const play = async (): Promise<void> => {
      decoder.current ??= openAnimation(url);
      const animation = await decoder.current;
      const frameCount = animation.tracks.selectedTrack?.frameCount ?? 1;
      while (!isStopped() && canvas.current !== null) {
        const { image: frame } = await animation.decode({ frameIndex: nextFrame.current });
        const ms = frame.duration === null ? DEFAULT_FRAME_MS : frame.duration / 1000;
        const bitmap = await toBitmap(frame, canvas.current);
        frame.close();
        // stopped while it was decoded: the frame before stays
        if (isStopped()) return;
        show(canvas.current, bitmap);
        setIsCovered(true);
        nextFrame.current = (nextFrame.current + 1) % frameCount;
        await wait(ms);
      }
    };
    // without the animation its first frame stays
    play().catch(() => {});
    return (): void => stop.abort();
  }, [isRunning, url]);

  useEffect(
    () => (): void => {
      decoder.current?.then((animation) => animation.close()).catch(() => {});
      decoder.current = undefined;
    },
    [],
  );

  const toggle = async (): Promise<void> => {
    if (!hasPlayer && canvas.current !== null && image.current !== null) {
      setIsCovered(isPlaying && (await copyFrame(canvas.current, image.current)));
    }
    setChoice(!isPlaying);
  };

  const isImageMoving = isAnimated && !hasPlayer && (isPlaying || isCovered);
  return { image, canvas, isImageMoving, isCovered, isPlaying, toggle };
};
