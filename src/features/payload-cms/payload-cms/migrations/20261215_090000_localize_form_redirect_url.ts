import { migrateFormRedirectUrls } from '@/features/payload-cms/payload-cms/initialization/migrate-form-redirect-url';
import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/** Gives every enabled language its own redirect address on forms and their versions. */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  await migrateFormRedirectUrls(payload);
}

/** Not reversible: the localized address is what the form reads now. */
export async function down(): Promise<void> {}
