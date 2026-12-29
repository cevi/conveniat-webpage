import { MAP_POSITION_PARAMETER, parseMapPosition } from '@/utils/map-position';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';

/**
 * The position the address names, `?position=<latitude>,<longitude>`, as the location in a chat
 * links to it. The address alone holds it, so the same link works again after it was closed.
 */
export const useLinkedPosition = (enabled: boolean): [number, number] | undefined => {
  const value = useSearchParams().get(MAP_POSITION_PARAMETER);
  return useMemo(() => (enabled ? parseMapPosition(value) : undefined), [enabled, value]);
};

/** Closes the position, by taking it out of the address. */
export const clearPositionFromUrl = (): void => {
  const url = new URL(globalThis.location.href);
  if (!url.searchParams.has(MAP_POSITION_PARAMETER)) return;
  url.searchParams.delete(MAP_POSITION_PARAMETER);
  globalThis.history.replaceState({}, '', url.toString());
};
