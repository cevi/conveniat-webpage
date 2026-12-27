import type { StaticTranslationString } from '@/types/types';

/**
 * The seven Regionalverbände of the Cevi Schweiz, by the value the Teilnahmeprognose stores for
 * each, in the order lists of regions fall back to.
 */
export const REGION_KEYS = [
  'region_basel',
  'region_zuerich',
  'region_ws',
  'ag_so_lu_zg',
  'region_bern',
  'region_ostschweiz',
  'uc',
] as const;

export type RegionKey = (typeof REGION_KEYS)[number];

export const isRegionKey = (value: unknown): value is RegionKey =>
  (REGION_KEYS as readonly unknown[]).includes(value);

export const REGION_NAMES: Record<RegionKey, StaticTranslationString> = {
  region_basel: { de: 'Basel', en: 'Basel', fr: 'Bâle' },
  region_zuerich: { de: 'Zürich', en: 'Zurich', fr: 'Zurich' },
  region_ws: {
    de: 'Winterthur-Schaffhausen',
    en: 'Winterthur-Schaffhausen',
    fr: 'Winterthour-Schaffhouse',
  },
  ag_so_lu_zg: { de: 'AG-SO-LU-ZG', en: 'AG-SO-LU-ZG', fr: 'AG-SO-LU-ZG' },
  region_bern: { de: 'Bern', en: 'Bern', fr: 'Berne' },
  region_ostschweiz: { de: 'Ostschweiz', en: 'Eastern Switzerland', fr: 'Suisse orientale' },
  uc: { de: 'Romandie (UC)', en: 'Romandie (UC)', fr: 'Romandie (UC)' },
};
