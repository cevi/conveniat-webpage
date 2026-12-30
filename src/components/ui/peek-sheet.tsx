'use client';

import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useIsDesktop } from '@/hooks/use-is-desktop';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { fitToVisualViewport } from '@/utils/fit-to-visual-viewport';
import { cn } from '@/utils/tailwindcss-override';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { PanInfo } from 'framer-motion';
import { motion, useReducedMotion } from 'framer-motion';
import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const moreLabel: StaticTranslationString = {
  de: 'Mehr anzeigen',
  en: 'Show more',
  fr: 'Afficher plus',
};

const lessLabel: StaticTranslationString = {
  de: 'Weniger anzeigen',
  en: 'Show less',
  fr: 'Afficher moins',
};

/** How far a {@link PeekSheet} is pulled up. */
export type SheetSnap = 'peek' | 'half' | 'full';

/**
 * Marks the part of a sheet's content that its peek shows: the peek ends where this part does.
 * Without one the peek is as high as {@link DEFAULT_PEEK_HEIGHT}.
 */
export const SHEET_PEEK_ATTRIBUTE = 'data-sheet-peek';

const DEFAULT_PEEK_HEIGHT = 236;

const snaps: readonly SheetSnap[] = ['peek', 'half', 'full'];

/** How much of the screen a sheet takes at most. */
const maxShares: Record<SheetSnap, number> = { peek: 0.45, half: 0.5, full: 0.85 };

/**
 * The heights in CSS. A sheet is never higher than its content, which {@link useMeasuredContent}
 * measures.
 */
const snapHeights: Record<SheetSnap, string> = {
  peek: `min(var(--sheet-peek, ${DEFAULT_PEEK_HEIGHT}px), ${maxShares.peek * 100}dvh)`,
  half: `min(var(--sheet-content, 100dvh), ${maxShares.half * 100}dvh)`,
  full: `min(var(--sheet-content, 100dvh), ${maxShares.full * 100}dvh)`,
};

/** What a sheet measures in pixels: all of it, and the part its peek shows. */
interface MeasuredContent {
  peek: number;
  content: number;
}

const NOT_MEASURED: MeasuredContent = {
  peek: DEFAULT_PEEK_HEIGHT,
  content: Number.POSITIVE_INFINITY,
};

/** {@link snapHeights} in pixels. */
export const snapHeightsIn = (
  viewportHeight: number,
  { peek, content }: MeasuredContent = NOT_MEASURED,
): Record<SheetSnap, number> => ({
  peek: Math.min(peek, viewportHeight * maxShares.peek),
  half: Math.min(content, viewportHeight * maxShares.half),
  full: Math.min(content, viewportHeight * maxShares.full),
});

/** The lowest snap that shows as much as the sheet ever does. */
const topSnapOf = (heights: Record<SheetSnap, number>): SheetSnap =>
  snaps.find((snap) => heights[snap] > heights.full - 1) ?? 'full';

/** a flick carries the sheet on for as long as this, in seconds */
const FLICK_SECONDS = 0.2;
/** pulled down to less than this part of its peek, the sheet closes */
const CLOSE_FRACTION = 0.6;

/**
 * Where a sheet let go at `height` comes to rest: at the one of its snap `heights` nearest to where
 * its speed would carry it, `velocity` in pixels a second, downwards positive. It closes only from
 * below its peek, so a flick down from further up stops at the peek first.
 */
export const settleSheet = (
  height: number,
  velocity: number,
  heights: Record<SheetSnap, number>,
): SheetSnap | 'closed' => {
  const { peek } = heights;
  const carried = height - velocity * FLICK_SECONDS;
  if (height < peek && carried < peek * CLOSE_FRACTION) return 'closed';

  return snaps.reduce((nearest, candidate) =>
    Math.abs(heights[candidate] - carried) < Math.abs(heights[nearest] - carried)
      ? candidate
      : nearest,
  );
};

/**
 * Measures the content of an open sheet, as often as its size changes, and says on the page the
 * sheet is rendered in how high that is, for {@link snapHeights}: in the DOM and before the first
 * effects run, because the page looks at the height of the sheet to move what it would cover.
 */
const useMeasuredContent = (
  area: React.RefObject<HTMLDivElement | null>,
  contentKey: string | undefined,
): { measured: React.RefObject<MeasuredContent | undefined>; topSnap: SheetSnap } => {
  const measured = useRef<MeasuredContent | undefined>(undefined);
  const [topSnap, setTopSnap] = useState<SheetSnap>('full');

  useLayoutEffect(() => {
    const page = area.current?.parentElement;
    const header = area.current?.querySelector('[data-sheet-header]');
    const content = area.current?.querySelector('[data-sheet-content]');
    if (page == undefined || header == undefined || content == undefined) return;

    const measure = (): void => {
      const { top, height } = content.getBoundingClientRect();
      // nothing is laid out on a hidden page
      if (height === 0) return;
      const above = header.getBoundingClientRect().height;
      const peekPart = content.querySelector(`[${SHEET_PEEK_ATTRIBUTE}]`);
      const peek =
        peekPart === null
          ? DEFAULT_PEEK_HEIGHT
          : Math.ceil(above + peekPart.getBoundingClientRect().bottom - top);
      measured.current = { peek, content: Math.ceil(above + height) };
      page.style.setProperty('--sheet-peek', `${measured.current.peek}px`);
      page.style.setProperty('--sheet-content', `${measured.current.content}px`);
      setTopSnap(topSnapOf(snapHeightsIn(globalThis.innerHeight, measured.current)));
    };
    measure();
    // the test environment has none
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    observer?.observe(header);
    observer?.observe(content);
    return (): void => {
      observer?.disconnect();
      page.style.removeProperty('--sheet-peek');
      page.style.removeProperty('--sheet-content');
    };
  }, [area, contentKey]);

  return { measured, topSnap };
};

/**
 * How much of its bottom a page keeps clear of the sheet, as a CSS variable on the element the
 * sheet is rendered in. The page's own controls count with it to stand on the sheet. Pulled up to
 * its full height the sheet leaves no room for them, and covers them.
 */
const useSheetHeightVariable = (
  area: React.RefObject<HTMLDivElement | null>,
  snap: SheetSnap | undefined,
): void => {
  useEffect(() => {
    const page = area.current?.parentElement;
    if (page === null || page === undefined || snap === undefined) return;
    page.style.setProperty('--sheet-height', snapHeights[snap === 'full' ? 'half' : snap]);
    return (): void => {
      page.style.removeProperty('--sheet-height');
    };
  }, [area, snap]);
};

/** A panel slides in from the side it is docked to; a sheet comes up from below. */
const motionFrom = (docked: boolean): { x?: number; y?: string; opacity?: number } =>
  docked ? { x: -24, opacity: 0 } : { y: '100%' };

export interface PeekSheetProperties {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** how far the sheet is pulled up; the page can lower it to show what is behind it */
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  /** what the content is about, like an id: another one starts again at the top */
  contentKey: string;
  /** an attribute on the area the sheet covers at rest, for the page to measure */
  areaAttribute?: string;
  /**
   * The height, in CSS, that the page's own controls take at the top of the docked panel: they
   * stand on it, and what the panel is about starts below them.
   */
  dockedTop?: string | undefined;
  header: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The `BottomSheet` beside a page that stays in use, see its `modal`. It is rendered in place, not
 * in a portal: it stands on the app's tab bar, whose height only the app shell's content knows.
 */
export const PeekSheet: React.FC<PeekSheetProperties> = ({
  open,
  onOpenChange,
  snap,
  onSnapChange,
  contentKey,
  areaAttribute,
  dockedTop,
  header,
  children,
}) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const docked = useIsDesktop();
  const reduceMotion = useReducedMotion() ?? false;
  const areaReference = useRef<HTMLDivElement>(null);
  // the on-screen keyboard leaves the page its height, so the sheet stands on the keyboard itself
  const attachArea = useCallback((element: HTMLDivElement | null) => {
    areaReference.current = element;
    const stopFitting = fitToVisualViewport(element);
    return (): void => {
      areaReference.current = null;
      stopFitting?.();
    };
  }, []);
  useSheetHeightVariable(areaReference, open && !docked ? snap : undefined);
  const { measured, topSnap } = useMeasuredContent(
    areaReference,
    open && !docked ? contentKey : undefined,
  );
  const isAtTop = snaps.indexOf(snap) >= snaps.indexOf(topSnap);
  const sheetReference = useRef<HTMLDivElement>(null);
  const openerReference = useRef<HTMLElement | undefined>(undefined);
  // the height under the finger, and the one the pull started from
  const [pulledHeight, setPulledHeight] = useState<number | undefined>();
  const startHeight = useRef(0);
  // a mouse that pulled the sheet at a link clicks it on letting go
  const wasPulled = useRef(false);

  const heightAt = ({ offset }: PanInfo): number => Math.max(0, startHeight.current - offset.y);

  const pull = {
    onPanStart: (): void => {
      startHeight.current = sheetReference.current?.offsetHeight ?? 0;
      wasPulled.current = true;
    },
    onPan: (_: unknown, info: PanInfo): void => setPulledHeight(heightAt(info)),
    onPanEnd: (_: unknown, info: PanInfo): void => {
      setPulledHeight(undefined);
      const heights = snapHeightsIn(globalThis.innerHeight, measured.current);
      const settled = settleSheet(heightAt(info), info.velocity.y, heights);
      if (settled === 'closed') onOpenChange(false);
      else onSnapChange(settled);
    },
  };

  // the top of the sheet stays below the header of the app, and its foot above the tab bar or the
  // on-screen keyboard, whichever reaches higher. iOS scrolls the page under the keyboard, so the
  // sheet is never higher than what is left to see either.
  const maxHeight =
    'max-h-[calc(min(100dvh-var(--app-content-top,0px)-max(var(--app-tab-bar-height,0px),var(--visual-viewport-bottom,0px)),var(--visual-viewport-height,100dvh))-12px)]';

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal={false}>
      {open && (
        // The area at rest. The sheet in it slides in and follows the finger, so measuring that one
        // would give the height of a single frame.
        <div
          ref={attachArea}
          {...(areaAttribute !== undefined && { [areaAttribute]: '' })}
          className={cn(
            'pointer-events-none z-[110]',
            docked
              ? 'absolute inset-y-0 left-0 w-[380px] max-w-full'
              : cn(
                  'fixed inset-x-0 bottom-[max(var(--app-tab-bar-height,0px),var(--visual-viewport-bottom,0px))] mx-auto w-full max-w-xl',
                  maxHeight,
                ),
          )}
          style={docked ? undefined : { height: snapHeights[snap] }}
        >
          <DialogPrimitive.Content
            asChild
            aria-describedby={undefined}
            // the page stays in use: a tap on it neither closes the sheet nor loses its focus
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              const opener = document.activeElement;
              openerReference.current =
                opener instanceof HTMLElement && opener !== document.body ? opener : undefined;
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              // focus that has moved on, like into the page's search, stays where it is
              if (document.activeElement === document.body) {
                openerReference.current?.focus({ preventScroll: true });
              }
            }}
          >
            <motion.div
              ref={sheetReference}
              className={cn(
                'pointer-events-auto absolute flex flex-col overflow-hidden bg-white focus:outline-none',
                docked
                  ? 'border-line inset-0 rounded-r-[14px] border-r shadow-[2px_0_12px_rgba(0,0,0,0.08)]'
                  : cn(
                      'inset-x-0 bottom-0 rounded-t-[24px] shadow-[0_-1px_10px_rgba(0,0,0,0.09)]',
                      maxHeight,
                      pulledHeight === undefined &&
                        !reduceMotion &&
                        'transition-[height] duration-200 ease-out',
                    ),
              )}
              style={
                docked ? { paddingTop: dockedTop } : { height: pulledHeight ?? snapHeights[snap] }
              }
              initial={reduceMotion ? false : motionFrom(docked)}
              animate={{ x: 0, y: 0, opacity: 1 }}
              transition={{ type: 'tween', duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
              onPointerDownCapture={() => {
                wasPulled.current = false;
              }}
              onClickCapture={(event) => {
                if (!wasPulled.current) return;
                wasPulled.current = false;
                event.preventDefault();
                event.stopPropagation();
              }}
            >
              <motion.div
                data-sheet-header=""
                className="shrink-0 touch-none select-none"
                {...(docked ? {} : pull)}
              >
                {docked && (
                  <div className={cn('h-3', dockedTop !== undefined && 'border-line border-t')} />
                )}
                {/* a sheet whose peek shows all of it can only be pulled down */}
                {!docked && topSnap === 'peek' && (
                  <div className="mx-auto w-9 pt-2 pb-1">
                    <div className="bg-rail h-1 rounded-full" />
                  </div>
                )}
                {!docked && topSnap !== 'peek' && (
                  // the grabber works with a tap and a key as well; its touch area is larger than it
                  <button
                    type="button"
                    aria-label={isAtTop ? lessLabel[locale] : moreLabel[locale]}
                    onClick={() =>
                      onSnapChange(isAtTop ? 'peek' : (snaps[snaps.indexOf(snap) + 1] ?? 'peek'))
                    }
                    className="focus-visible:focus-ring-inset relative mx-auto flex w-24 cursor-pointer justify-center rounded-full pt-2 pb-1 before:absolute before:inset-x-0 before:top-0 before:h-11"
                  >
                    <span aria-hidden="true" className="bg-rail h-1 w-9 rounded-full" />
                  </button>
                )}
                {header}
              </motion.div>

              {/* At its peek the sheet has no room to scroll in, so a finger anywhere on it pulls it
                  up; a wheel and the keyboard scroll it at every height. */}
              <motion.div
                key={contentKey}
                className={cn(
                  'min-h-0 flex-1 overflow-y-auto overscroll-contain',
                  !docked && snap === 'peek' && 'touch-pan-x select-none',
                )}
                {...(!docked && snap === 'peek' ? pull : {})}
              >
                {/* a mouse would drag a link or an image out of the sheet rather than pull it */}
                <div
                  data-sheet-content=""
                  className="flow-root px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
                  onDragStart={(event) => event.preventDefault()}
                >
                  {children}
                </div>
              </motion.div>
            </motion.div>
          </DialogPrimitive.Content>
        </div>
      )}
    </DialogPrimitive.Root>
  );
};
