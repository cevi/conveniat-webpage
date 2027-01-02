import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/** `_localized_status.de.published`, or the same inside a version. */
const PUBLISHED_STATUS_PATH = /^(?:version\.)?_localized_status\.\w+\.published$/;

/**
 * Drops every index on the published status of a language. Most documents are published and the
 * collections are small, so the indexes cost every save and speed up no query.
 *
 * It goes through the collections of the database and not those of the config, because some of the
 * indexes are on collections that carry the slug as their name and that Payload never reads.
 */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  const { db } = payload.db.connection;
  if (db === undefined) throw new Error('Cannot drop the indexes: MongoDB is not connected.');

  let dropped = 0;
  for (const { name } of await db.listCollections({ type: 'collection' }).toArray()) {
    // The login of the app may not read MongoDB's own collections, like `system.profile`.
    if (name.startsWith('system.')) continue;
    const collection = db.collection(name);
    for (const index of await collection.indexes()) {
      if (index.name === undefined) continue;
      if (!Object.keys(index.key).some((path) => PUBLISHED_STATUS_PATH.test(path))) continue;
      await collection.dropIndex(index.name);
      dropped++;
    }
  }
  payload.logger.info({ dropped }, 'Dropped the indexes on the published status');
}

/** Nothing to undo: an index holds no data of its own. */
export async function down(): Promise<void> {}
