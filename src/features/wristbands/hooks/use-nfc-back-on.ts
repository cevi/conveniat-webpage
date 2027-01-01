'use client';

import { usePageVisible } from '@/features/wristbands/hooks/use-page-visible';
import { isNfcSwitchedOn } from '@/features/wristbands/native-nfc';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Android tells the page nothing when NFC is switched on, e.g. from the quick settings. */
const CHECK_EVERY_MS = 2000;

/** How long a check the AVP asked for shows at least, or its answer would look like no answer. */
const SHOW_CHECK_MS = 600;

/**
 * Calls `onBackOn` once the phone's NFC is switched on: asks the app as soon as the page is on
 * the screen again, after the phone's settings, and every two seconds while it stays there.
 * `check` asks right away; an app that gives no answer counts as on then, and the scanner's own
 * session finds out.
 */
export const useNfcBackOn = (onBackOn: () => void): { checking: boolean; check: () => void } => {
  const visible = usePageVisible();
  const [checking, setChecking] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return (): void => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async (): Promise<void> => {
      const on = await isNfcSwitchedOn();
      if (stopped) return;
      if (on === true) onBackOn();
      else timer = setTimeout(() => void ask(), CHECK_EVERY_MS);
    };
    void ask();
    return (): void => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [visible, onBackOn]);

  const check = useCallback((): void => {
    setChecking(true);
    const shown = new Promise((resolve) => setTimeout(resolve, SHOW_CHECK_MS));
    void Promise.all([isNfcSwitchedOn(), shown]).then(([on]) => {
      if (!mounted.current) return;
      setChecking(false);
      if (on !== false) onBackOn();
    });
  }, [onBackOn]);

  return { checking, check };
};
