import type React from 'react';

/**
 * While the Karte loads: an empty map with its search and locate button where they will be,
 * so the controls do not jump in once the map draws.
 */
export default function MapLoading(): React.ReactNode {
  return (
    <div className="bg-map-ground fixed top-[calc(var(--app-content-top)-var(--app-logo-overhang,0px))] left-0 z-30 h-[calc(100dvh-var(--app-content-top)+var(--app-logo-overhang,0px))] w-full animate-pulse xl:left-(--app-content-left) xl:w-[calc(100dvw-var(--app-content-left))]">
      <div className="border-line absolute top-[calc(12px+var(--app-logo-overhang,0px))] right-[16px] left-[16px] h-[44px] rounded-[12px] border bg-white shadow-[0_2px_10px_rgba(0,0,0,0.15)] xl:right-auto xl:w-[348px]" />
      <div className="absolute right-[16px] bottom-[calc(var(--app-tab-bar-height)+44px)] h-[44px] w-[44px] rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.15)] xl:bottom-[145px]" />
    </div>
  );
}
