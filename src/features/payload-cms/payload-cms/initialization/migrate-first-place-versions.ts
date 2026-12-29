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
  const places = payload.db.collections[COLLECTION]?.collection;
  const versions = payload.db.versions[COLLECTION]?.collection;
  if (places === undefined || versions === undefined) return 0;

  let created = 0;
  // the raw driver, because a place can hold a value the schema no longer offers, like a color
  // with a `#` or the icon `MapPin`: the model would refuse to store it as a version
  for await (const { _id, ...version } of places.find({}, { projection: { __v: 0 } })) {
    if ((await versions.countDocuments({ parent: _id }, { limit: 1 })) > 0) continue;
    await versions.insertOne({
      parent: _id,
      version,
      createdAt: version['updatedAt'] as unknown,
      updatedAt: version['updatedAt'] as unknown,
      __v: 0,
    });
    created++;
  }
  payload.logger.info({ created }, 'Stored the first version of the places on the camp map');
  return created;
};
