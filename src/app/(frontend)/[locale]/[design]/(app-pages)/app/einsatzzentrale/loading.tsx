import type React from 'react';

/** While the Einsatzzentrale loads: the empty map with the sheet of the alerts at its peek. */
export default function EinsatzzentraleLoading(): React.ReactNode {
  return (
    <div className="bg-map-ground fixed top-(--app-content-top) left-0 z-30 h-[calc(100dvh-var(--app-content-top))] w-full animate-pulse xl:left-(--app-content-left) xl:w-[calc(100dvw-var(--app-content-left))]">
      <div className="absolute inset-x-0 bottom-(--app-tab-bar-height) mx-auto h-[min(236px,45dvh)] max-w-xl rounded-t-[24px] bg-white xl:inset-y-0 xl:left-0 xl:mx-0 xl:h-auto xl:w-[380px] xl:rounded-none xl:rounded-r-[14px]" />
    </div>
  );
}
