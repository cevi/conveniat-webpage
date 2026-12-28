import type { BasePayload } from 'payload';

const COLLECTION = 'camp-map-annotations';

/**
 * Stores the current state of every place on the camp map that has no version yet as its first one.
 *
 * Payload writes a version after each save, with the new state only. Without a first version, the
 * first change of such a place would leave nothing to go back to. Places in the trash count too.
 *
 * @returns how many places got their first version
 */
export const migrateFirstPlaceVersions = async (payload: BasePayload): Promise<number> => {
  // the adapter answers with every language and with the trash, which the local API does not
  const { docs } = await payload.db.find<{ id: string; createdAt: string; updatedAt: string }>({
    collection: COLLECTION,
    limit: 0,
    pagination: false,
  });

  let created = 0;
  for (const place of docs) {
    const { totalDocs } = await payload.db.countVersions({
      collection: COLLECTION,
      where: { parent: { equals: place.id } },
    });
    if (totalDocs > 0) continue;
    const { id, ...version } = place;
    await payload.db.createVersion({
      collectionSlug: COLLECTION,
      parent: id,
      autosave: false,
      createdAt: place.updatedAt,
      updatedAt: place.updatedAt,
      versionData: version,
    });
    created++;
  }
  payload.logger.info({ created }, 'Stored the first version of the places on the camp map');
  return created;
};
