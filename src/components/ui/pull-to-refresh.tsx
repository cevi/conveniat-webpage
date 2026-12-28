'use client';

import { useCurrentLocale } from '@/hooks/use-current-locale';
import { onlineStatusStore, useOnlineStatus } from '@/hooks/use-online-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Check, Loader2, WifiOff, X } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface PullToRefreshProperties {
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
  className?: string | undefined;
  /** Content displacement (px, after damping) at which releasing starts a refresh. */
  pullThreshold?: number | undefined;
  errorMessage?: string | undefined;
}

type RefreshPhase = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done' | 'offline';

const PULL_DAMPING = 0.45;
const HOLD_DISTANCE = 60;
const DONE_DURATION_MS = 500;
const OFFLINE_DURATION_MS = 700;
const REFRESH_TIMEOUT_MS = 10_000;

const refreshingStatus: StaticTranslationString = {
  de: 'Wird aktualisiert …',
  en: 'Refreshing …',
  fr: 'Actualisation en cours …',
};

const refreshedStatus: StaticTranslationString = {
  de: 'Aktualisiert',
  en: 'Updated',
  fr: 'Actualisé',
};

const offlineStatus: StaticTranslationString = {
  de: 'Offline – keine Aktualisierung möglich',
  en: 'Offline — cannot refresh',
  fr: 'Hors ligne — actualisation impossible',
};

const defaultErrorMessage: StaticTranslationString = {
  de: 'Konnte nicht aktualisiert werden.',
  en: 'Could not refresh.',
  fr: 'Actualisation impossible.',
};

const dismissErrorLabel: StaticTranslationString = {
  de: 'Hinweis schliessen',
  en: 'Dismiss',
  fr: 'Fermer le message',
};

/**
 * How far the list is scrolled from its top. A phone scrolls the window, a wide screen the
 * column the list sits in, so any scrolled ancestor counts: reading the window alone let a pull
 * in a scrolled column refresh instead of scrolling back up.
 */
const getScrollTop = (element: HTMLElement | null): number => {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    if (node.scrollTop > 0) return node.scrollTop;
  }
  return Math.max(globalThis.scrollY, 0);
};

/** Clears a pending feedback timer when the component unmounts. */
const useTimeoutCleanup = (
  timerReference: React.RefObject<ReturnType<typeof setTimeout> | undefined>,
): void => {
  useEffect(() => {
    return (): void => {
      if (timerReference.current !== undefined) {
        clearTimeout(timerReference.current);
        timerReference.current = undefined;
      }
    };
  }, [timerReference]);
};

const runWithTimeout = async (work: Promise<void>, timeoutMs: number): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Pull-to-refresh timed out')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
};

export const PullToRefresh: React.FC<PullToRefreshProperties> = ({
  onRefresh,
  children,
  className,
  pullThreshold = 52,
  errorMessage,
}) => {
  const isOnline = useOnlineStatus();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const [phase, setPhase] = useState<RefreshPhase>('idle');
  const [hasError, setHasError] = useState(false);
  const pullDistance = useMotionValue(0);
  const containerReference = useRef<HTMLDivElement>(null);
  const startYReference = useRef<number | undefined>(undefined);
  const startXReference = useRef<number | undefined>(undefined);
  const isPullingReference = useRef(false);
  const phaseReference = useRef<RefreshPhase>('idle');
  const settleTimerReference = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useTimeoutCleanup(settleTimerReference);

  const updatePhase = useCallback((next: RefreshPhase): void => {
    phaseReference.current = next;
    setPhase(next);
  }, []);

  const isHeldPhase = phase === 'refreshing' || phase === 'done' || phase === 'offline';

  // Framer Motion transforms for smooth fading and scaling of the refresh indicator
  const indicatorOpacity = useTransform(pullDistance, (value: number) =>
    phaseReference.current === 'refreshing' ||
    phaseReference.current === 'done' ||
    phaseReference.current === 'offline'
      ? 1
      : Math.min(value / 30, 1),
  );
  const indicatorScale = useTransform(pullDistance, (value: number) =>
    phaseReference.current === 'refreshing' ||
    phaseReference.current === 'done' ||
    phaseReference.current === 'offline'
      ? 1
      : Math.min(0.6 + (value / pullThreshold) * 0.4, 1),
  );
  const iconRotation = useTransform(pullDistance, (value: number) => Math.min(value * 3, 360));

  const retract = useCallback((): void => {
    updatePhase('idle');
    animate(pullDistance, 0, { type: 'spring', stiffness: 300, damping: 30 });
  }, [pullDistance, updatePhase]);

  const showBriefPhase = useCallback(
    (nextPhase: 'done' | 'offline', durationMs: number): void => {
      if (settleTimerReference.current !== undefined) {
        clearTimeout(settleTimerReference.current);
      }
      updatePhase(nextPhase);
      animate(pullDistance, HOLD_DISTANCE, { type: 'spring', stiffness: 300, damping: 30 });
      settleTimerReference.current = setTimeout(() => {
        settleTimerReference.current = undefined;
        retract();
      }, durationMs);
    },
    [pullDistance, retract, updatePhase],
  );

  const triggerRefresh = useCallback(async (): Promise<void> => {
    if (
      phaseReference.current === 'refreshing' ||
      phaseReference.current === 'done' ||
      phaseReference.current === 'offline'
    ) {
      return;
    }

    setHasError(false);

    if (!isOnline || !onlineStatusStore.getSnapshot()) {
      showBriefPhase('offline', OFFLINE_DURATION_MS);
      return;
    }

    updatePhase('refreshing');
    animate(pullDistance, HOLD_DISTANCE, { type: 'spring', stiffness: 300, damping: 30 });

    try {
      await runWithTimeout(onRefresh(), REFRESH_TIMEOUT_MS);
      if (onlineStatusStore.getSnapshot()) {
        showBriefPhase('done', DONE_DURATION_MS);
      } else {
        showBriefPhase('offline', OFFLINE_DURATION_MS);
      }
    } catch {
      if (onlineStatusStore.getSnapshot()) {
        setHasError(true);
        retract();
      } else {
        showBriefPhase('offline', OFFLINE_DURATION_MS);
      }
    }
  }, [isOnline, onRefresh, pullDistance, retract, showBriefPhase, updatePhase]);

  const handleTouchStart = useCallback((event: React.TouchEvent<HTMLDivElement>): void => {
    const container = containerReference.current;
    // React touch events bubble through portals (e.g. Radix BottomSheet / AlertDialog),
    // so ignore any touch that did not originate inside this element's DOM subtree.
    if (
      container === null ||
      !(event.target instanceof Node) ||
      !container.contains(event.target)
    ) {
      startYReference.current = undefined;
      startXReference.current = undefined;
      return;
    }

    const touch = event.touches[0];
    const scrollTop = getScrollTop(container);
    if (scrollTop <= 0 && phaseReference.current === 'idle' && touch) {
      startYReference.current = touch.clientY;
      startXReference.current = touch.clientX;
      isPullingReference.current = false;
    } else {
      startYReference.current = undefined;
      startXReference.current = undefined;
    }
  }, []);

  const handleTouchMove = useCallback(
    (event: React.TouchEvent<HTMLDivElement>): void => {
      const touch = event.touches[0];
      if (
        startYReference.current === undefined ||
        startXReference.current === undefined ||
        phaseReference.current === 'refreshing' ||
        phaseReference.current === 'done' ||
        phaseReference.current === 'offline' ||
        !touch
      ) {
        return;
      }

      const currentY = touch.clientY;
      const currentX = touch.clientX;
      const dy = currentY - startYReference.current;
      const dx = currentX - startXReference.current;
      const scrollTop = getScrollTop(containerReference.current);

      // Enforce directional locking:
      // If horizontal gesture is stronger than vertical gesture, ignore pull-to-refresh (user is swiping sideways!)
      if (Math.abs(dx) > Math.abs(dy)) {
        startYReference.current = undefined;
        startXReference.current = undefined;
        if (isPullingReference.current) {
          isPullingReference.current = false;
          updatePhase('idle');
          animate(pullDistance, 0, { type: 'spring', stiffness: 400, damping: 30 });
        }
        return;
      }

      // Only activate pull-to-refresh if dragging strictly vertically downward at top of page
      if (scrollTop <= 0 && dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        isPullingReference.current = true;
        if (hasError) setHasError(false);
        const distance = Math.min(dy * PULL_DAMPING, pullThreshold * 1.6);
        pullDistance.set(distance);
        updatePhase(distance >= pullThreshold ? 'ready' : 'pulling');
      } else if (isPullingReference.current && dy <= 0) {
        pullDistance.set(0);
        isPullingReference.current = false;
        updatePhase('idle');
      }
    },
    [hasError, pullDistance, pullThreshold, updatePhase],
  );

  const handleTouchEnd = useCallback((): void => {
    if (startYReference.current === undefined) return;
    startYReference.current = undefined;
    startXReference.current = undefined;

    if (isPullingReference.current) {
      isPullingReference.current = false;
      const currentDistance = pullDistance.get();
      if (currentDistance >= pullThreshold) {
        void triggerRefresh();
      } else {
        updatePhase('idle');
        animate(pullDistance, 0, { type: 'spring', stiffness: 400, damping: 30 });
      }
    }
  }, [pullDistance, pullThreshold, triggerRefresh, updatePhase]);

  const handleTouchCancel = useCallback((): void => {
    startYReference.current = undefined;
    startXReference.current = undefined;
    isPullingReference.current = false;
    if (phaseReference.current === 'pulling' || phaseReference.current === 'ready') {
      updatePhase('idle');
      animate(pullDistance, 0, { type: 'spring', stiffness: 400, damping: 30 });
    }
  }, [pullDistance, updatePhase]);

  let liveText = '';
  switch (phase) {
    case 'refreshing': {
      liveText = refreshingStatus[locale];
      break;
    }
    case 'done': {
      liveText = refreshedStatus[locale];
      break;
    }
    case 'offline': {
      liveText = offlineStatus[locale];
      break;
    }
    default: {
      break;
    }
  }

  let computedIndicatorOpacity: number | typeof indicatorOpacity = indicatorOpacity;
  if (isHeldPhase) computedIndicatorOpacity = 1;
  else if (phase === 'idle' && hasError) computedIndicatorOpacity = 0;

  return (
    <div
      ref={containerReference}
      data-pull-to-refresh=""
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      className={cn('relative', className)}
    >
      <span className="sr-only" aria-live="polite">
        {liveText}
      </span>

      {/* Refresh Indicator */}
      <motion.div
        aria-hidden="true"
        style={{
          opacity: computedIndicatorOpacity,
          scale: isHeldPhase ? 1 : indicatorScale,
        }}
        className="pointer-events-none absolute top-2 left-0 z-0 flex w-full justify-center"
      >
        <div
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-full border bg-white shadow-md transition-colors',
            phase === 'ready'
              ? 'border-conveniat-green ring-conveniat-green ring-1'
              : 'border-line',
          )}
        >
          {phase === 'refreshing' && (
            <Loader2 className="text-conveniat-green h-6 w-6 animate-spin" />
          )}
          {phase === 'done' && <Check className="text-conveniat-green h-6 w-6" />}
          {phase === 'offline' && <WifiOff className="h-5 w-5 text-green-500" />}
          {(phase === 'idle' || phase === 'pulling' || phase === 'ready') && (
            <motion.div style={{ rotate: iconRotation }}>
              <Loader2 className="text-conveniat-green h-6 w-6" />
            </motion.div>
          )}
        </div>
      </motion.div>

      {/* Content */}
      <motion.div
        style={{ y: pullDistance }}
        aria-busy={phase === 'refreshing'}
        className="relative z-10"
      >
        {hasError && (
          <p
            role="alert"
            className="border-danger-line bg-danger-soft text-danger-text mb-3 flex min-h-11 items-center justify-between gap-3 rounded-xl border py-1 pr-1 pl-4 text-sm"
          >
            <span>{errorMessage ?? defaultErrorMessage[locale]}</span>
            <button
              type="button"
              onClick={() => setHasError(false)}
              aria-label={dismissErrorLabel[locale]}
              className="hover:bg-danger-line/40 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </p>
        )}
        {children}
      </motion.div>
    </div>
  );
};
