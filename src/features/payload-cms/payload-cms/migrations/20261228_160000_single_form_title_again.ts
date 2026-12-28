import { migrateFormTitles } from '@/features/payload-cms/payload-cms/initialization/migrate-form-title';
import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/** Gives a single title to the forms a replica without it saved during the rollout. */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  await migrateFormTitles(payload);
}

/** Not reversible: the titles of the other languages are gone. */
export async function down(): Promise<void> {}
