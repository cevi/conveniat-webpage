import { migrateFormTitles } from '@/features/payload-cms/payload-cms/initialization/migrate-form-title';
import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/** Gives every form and its versions one internal title for all languages. */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  await migrateFormTitles(payload);
}

/** Not reversible: the titles of the other languages are gone. */
export async function down(): Promise<void> {}
