'use client';

import { useEffect, useState } from 'react';

const TICK_MS = 15_000;

/**
 * The clock "seit 4 Min" counts from. It moves on although nothing else on the screen changes;
 * a quarter of a minute keeps the count within its minute without waking a phone every second.
 */
export const useCampNow = (): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return (): void => clearInterval(timer);
  }, []);
  return now;
};
