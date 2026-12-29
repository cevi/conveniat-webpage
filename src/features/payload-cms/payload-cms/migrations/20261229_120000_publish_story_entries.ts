import { migrateStoryPublishing } from '@/features/payload-cms/payload-cms/initialization/migrate-story-publishing';
import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/** Publishes the story as it stands, so nothing vanishes from the app with the publishing status. */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  await migrateStoryPublishing(payload);
}

/** Nothing to undo: code without the publishing status never reads it. */
export async function down(): Promise<void> {}
