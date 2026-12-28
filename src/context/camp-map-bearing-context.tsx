'use client';

import type React from 'react';
import { createContext, useContext } from 'react';

const CampMapBearingContext = createContext(0);

/**
 * Hands the orientation of the camp map, an env value only the server reads, to the small maps
 * in client components, so they are turned the same way.
 */
export const CampMapBearingProvider: React.FC<{
  /** degrees clockwise from north */
  bearing: number;
  children: React.ReactNode;
}> = ({ bearing, children }) => (
  <CampMapBearingContext.Provider value={bearing}>{children}</CampMapBearingContext.Provider>
);

/** The orientation of the camp map in degrees clockwise from north; north outside the app pages. */
export const useCampMapBearing = (): number => useContext(CampMapBearingContext);
