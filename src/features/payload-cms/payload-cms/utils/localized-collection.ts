import { translatedFromField } from '@/features/payload-cms/payload-cms/hooks/outdated-translations';
import {
  getPublishingStatus,
  storedPublishingStatusField,
} from '@/features/payload-cms/payload-cms/hooks/publishing-status';
import {
  bookkeepingAdmin,
  noDiffComponent,
} from '@/features/payload-cms/payload-cms/shared-fields/bookkeeping-admin';
import { rememberDraftSave } from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { localizedStatusSchema } from '@/features/payload-cms/payload-cms/utils/localized-status-schema';
import type { CollectionConfig } from 'payload';

/**
 * This is a utility function that adds the necessary fields to a collection to make it localized.
 *
 * It adds a field called `_localized_status` to the collection, which is a JSON field that contains
 * the publishing status of the document in each locale. It also modifies the `admin` configuration
 * of the collection to use custom components for the Publish button and the publishing status field.
 *
 * @param config The collection configuration to localize
 * @param options.marksOutdatedTranslations Whether French and English are marked once German has
 *   changed since they were published
 * @param options.hasPublicPage Whether a document has a page of its own to share a preview link of
 */
export const asLocalizedCollection = (
  config: CollectionConfig,
  {
    marksOutdatedTranslations = false,
    hasPublicPage = true,
  }: { marksOutdatedTranslations?: boolean; hasPublicPage?: boolean } = {},
): CollectionConfig => {
  const editViews = config.admin?.components?.views?.edit;

  return {
    ...config, // we keep most of the original collection configuration
    // Payload picks include or exclude mode from the first `false` or nested object it
    // meets in a select (`getSelectMode`). Merging `versions: false` into a collection's
    // own list of fields to populate would make that list's meaning depend on key order.
    defaultPopulate: config.defaultPopulate ?? { versions: false },
    hooks: {
      ...config.hooks,
      // the drafts enabled below autosave every second, which must not flush the cache
      beforeOperation: [...(config.hooks?.beforeOperation ?? []), rememberDraftSave],
    },
    admin: {
      defaultColumns: ['id', 'publishingStatus', 'title'],
      ...config.admin,
      components: {
        ...config.admin?.components,
        beforeList: [
          // disable publishing and unpublishing action for list view
          // and remove the Edit Many action
          '@/features/payload-cms/payload-cms/components/disable-actions/disable-many-actions',
        ],
        views: {
          ...config.admin?.components?.views,
          edit:
            // a root view replaces every nested view, the version history included
            editViews?.root === undefined
              ? {
                  ...editViews,
                  // the history split into drafts, the live version and earlier publications
                  versions: {
                    Component: '@/features/payload-cms/payload-cms/views/version-history-view',
                  },
                }
              : editViews,
        },
        edit: {
          ...config.admin?.components?.edit,
          beforeDocumentControls: [
            {
              path: '@/features/payload-cms/payload-cms/components/multi-lang-publishing/publishing-status-client',
            },
            ...(hasPublicPage
              ? [{ path: '@/features/payload-cms/payload-cms/components/qr-code/qr-code' }]
              : []),
            {
              path: '@/features/payload-cms/payload-cms/components/live-preview-restorer',
            },
            {
              path: '@/features/payload-cms/payload-cms/components/auto-translate/auto-translate',
            },
          ],
          // modify the Publish button to publish only the current locale
          PublishButton:
            '@/features/payload-cms/payload-cms/components/multi-lang-publishing/publish-localized',
        },
      },
    },
    fields: [
      {
        name: 'publishingStatus',
        type: 'json',
        admin: {
          readOnly: true,
          hidden: true,
          components: {
            Cell: '@/features/payload-cms/payload-cms/components/multi-lang-publishing/publishing-status',
            Diff: noDiffComponent,
          },
        },
        access: {
          create: () => false,
          update: () => false,
        },
        virtual: true,
        hooks: {
          afterRead: [getPublishingStatus(config)],
        },
      },
      storedPublishingStatusField,

      // add the localized publishing status field
      {
        name: '_localized_status',
        type: 'json', // required
        required: true,
        localized: true,
        defaultValue: {
          published: false,
        },
        // we use a custom JSON schema for the field
        // in order to generate the correct types
        jsonSchema: localizedStatusSchema,
        admin: bookkeepingAdmin,
        hooks: {
          // a copy starts unpublished in every language, whatever the original is
          beforeDuplicate: [(): { published: boolean } => ({ published: false })],
        },
      },

      {
        name: '_disable_unpublishing',
        type: 'checkbox',
        admin: bookkeepingAdmin,
        localized: false,
        defaultValue: false,
      },

      {
        name: '_locale',
        type: 'text',
        required: true,
        localized: true,
        admin: bookkeepingAdmin,
      },

      ...(marksOutdatedTranslations
        ? [
            translatedFromField(config.fields),
            {
              name: 'outdatedTranslationHint',
              type: 'ui' as const,
              admin: {
                components: {
                  Field:
                    '@/features/payload-cms/payload-cms/components/multi-lang-publishing/outdated-translation-hint',
                },
              },
            },
          ]
        : []),

      // add the existing fields from the original collection
      ...config.fields,
    ],

    // versioning must be enabled for localized collections
    versions: {
      maxPerDoc: 100,
      drafts: {
        autosave: {
          interval: 1000,
        },
      },
    },
  };
};
