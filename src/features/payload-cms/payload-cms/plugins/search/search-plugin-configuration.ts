import { beforeSyncWithSearch } from '@/features/payload-cms/payload-cms/plugins/search/before-sync';
import { searchOverrides } from '@/features/payload-cms/payload-cms/plugins/search/search-overrides';
import { skipSyncOfDraftsAndRestrictedDocuments } from '@/features/payload-cms/payload-cms/plugins/search/skip-sync';
import { searchPlugin } from '@payloadcms/plugin-search';

/**
 * Search Plugin Configuration
 *
 * @see https://payloadcms.com/docs/plugins/search
 *
 */
export const searchPluginConfiguration = searchPlugin({
  collections: ['generic-page', 'documents', 'timeline'],
  searchOverrides: searchOverrides,
  beforeSync: beforeSyncWithSearch,
  skipSync: skipSyncOfDraftsAndRestrictedDocuments,
});
