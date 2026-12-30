import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/**
 * Marks every programme block nobody has confirmed as provisional, so that the filter and the
 * grouping of the list find it. Written on the raw collection: `payload.update` would check every
 * required text of a block and count as an edit of it.
 */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  const entries = payload.db.collections['camp-schedule-entry']?.collection;
  if (entries === undefined) return;

  const { modifiedCount } = await entries.updateMany(
    { confirmationStatus: { $exists: false } },
    { $set: { confirmationStatus: 'provisional' } },
  );
  payload.logger.info(`Marked ${String(modifiedCount)} programme blocks as provisional`);
}

/** Nothing to undo: code without the status never reads it. */
export async function down(): Promise<void> {}
