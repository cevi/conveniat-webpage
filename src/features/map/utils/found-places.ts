import type { ExpressionSpecification } from 'maplibre-gl';

/** The ids of what the search is about, or nothing while nobody searches. */
export type FoundIds = ReadonlySet<string> | undefined;

/** How much of its strength a place keeps that the search is not about: enough to find one's way. */
export const FAINT = 0.35;

/** The full value for a feature with one of the ids, the faint one for every other. */
export const byFound = <T extends number | ExpressionSpecification>(
  foundIds: FoundIds,
  full: T,
  faint: T,
): T | ExpressionSpecification =>
  foundIds === undefined
    ? full
    : ['case', ['in', ['get', 'id'], ['literal', [...foundIds]]], full, faint];
