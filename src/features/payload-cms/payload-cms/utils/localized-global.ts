import { getPublishingStatusGlobal } from '@/features/payload-cms/payload-cms/hooks/publishing-status';
import {
  bookkeepingAdmin,
  noDiffComponent,
} from '@/features/payload-cms/payload-cms/shared-fields/bookkeeping-admin';
import { rememberDraftSaveGlobal } from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { localizedStatusSchema } from '@/features/payload-cms/payload-cms/utils/localized-status-schema';
import type { GlobalConfig } from 'payload';

/**
 * This is a utility function that adds the necessary fields to a global to make it localized.
 *
 * It adds a field called `_localized_status` to the global, which is a JSON field that contains
 * the publishing status of the document in each locale. It also modifies the `admin` configuration
 * of the global to use custom components for the Publish button and the publishing status field.
 *
 * @param config The global configuration to localize
 */
export const asLocalizedGlobal = (config: GlobalConfig): GlobalConfig => {
  return {
    ...config, // we keep most of the original collection configuration
    hooks: {
      ...config.hooks,
      // the drafts enabled below autosave every second, which must not flush the cache
      beforeOperation: [...(config.hooks?.beforeOperation ?? []), rememberDraftSaveGlobal],
    },
    admin: {
      ...config.admin,
      components: {
        ...config.admin?.components,
        elements: {
          ...config.admin?.components?.elements,
          // modify the Publish button to publish only the current locale
          PublishButton:
            '@/features/payload-cms/payload-cms/components/multi-lang-publishing/publish-localized',
          beforeDocumentControls: [
            {
              path: '@/features/payload-cms/payload-cms/components/multi-lang-publishing/publishing-status-client',
              clientProps: {
                isGlobal: true,
              },
            },
            ...(config.admin?.components?.elements?.beforeDocumentControls ?? []),
          ],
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
          afterRead: [getPublishingStatusGlobal(config)],
        },
      },

      // add the localized publishing status field
      {
        name: '_localized_status',
        type: 'json', // required
        required: true,
        localized: true,
        defaultValue: {
          published: true, // globals cannot be unpublished
        },
        // we use a custom JSON schema for the field
        // in order to generate the correct types
        jsonSchema: localizedStatusSchema,
        admin: bookkeepingAdmin,
      },
      {
        name: '_locale',
        type: 'text',
        required: true,
        localized: true,
        admin: bookkeepingAdmin,
      },
      {
        name: '_disable_unpublishing',
        type: 'checkbox',
        admin: bookkeepingAdmin,
        localized: false,
        defaultValue: false,
      },

      // add the existing fields from the original collection
      ...config.fields,
    ],

    // versioning must be enabled for localized collections
    versions: {
      max: 100,
      drafts: {
        autosave: {
          interval: 1000,
        },
      },
    },
  };
};
