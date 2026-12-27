import type * as maplibregl from 'maplibre-gl';
import type React from 'react';
import { createContext, useContext } from 'react';

export const MapContext = createContext<maplibregl.Map | undefined>(undefined);

export const MapContextProvider: React.FC<{
  children: React.ReactNode;
  map: maplibregl.Map | null | undefined;
}> = ({ children, map }) => {
  return <MapContext.Provider value={map ?? undefined}>{children}</MapContext.Provider>;
};

export const useMap = (): maplibregl.Map | undefined => {
  return useContext(MapContext);
};
