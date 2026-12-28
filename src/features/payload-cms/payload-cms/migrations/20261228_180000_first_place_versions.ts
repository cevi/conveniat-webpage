import { migrateFirstPlaceVersions } from '@/features/payload-cms/payload-cms/initialization/migrate-first-place-versions';
import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/** Gives every place on the camp map a first version, so its first change can be taken back. */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  await migrateFirstPlaceVersions(payload);
}

/** Nothing to undo: the versions are the history of the places. */
export async function down(): Promise<void> {}
