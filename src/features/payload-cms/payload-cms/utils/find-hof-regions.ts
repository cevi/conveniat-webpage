import type { RegionKey } from '@/config/regions';
import type { Payload } from 'payload';

/** The regions of every Hof, by the id of the Hof; a Hof nobody assigned is missing. */
export const findHofRegions = async (
  payload: Payload,
): Promise<ReadonlyMap<string, RegionKey[]>> => {
  const { docs } = await payload.find({
    collection: 'hof-regions',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    select: { hof: true, regions: true },
  });
  return new Map(
    docs.map(({ hof, regions }) => [typeof hof === 'string' ? hof : hof.id, regions ?? []]),
  );
};
