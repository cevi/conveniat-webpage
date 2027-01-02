import { canAccessDocuments } from '@/features/payload-cms/payload-cms/access-rules/can-access-id-in-collection';
import {
  canUploadMedia,
  hasAdminOrWebAccess,
  shouldHideInAdminPanel,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import {
  abortDocumentUploadHandler,
  finishDocumentUploadHandler,
  startDocumentUploadHandler,
} from '@/features/payload-cms/payload-cms/endpoints/document-upload-endpoints';
import {
  deletePreviewsOfDocument,
  dropOutdatedPreview,
  refreshPreview,
} from '@/features/payload-cms/payload-cms/hooks/document-preview-hooks';
import {
  cleanUpRefusedUpload,
  explainMissingUpload,
  prepareDirectUpload,
  refuseDuplicatingLargeFile,
  refuseTakenFilename,
} from '@/features/payload-cms/payload-cms/hooks/document-upload-hooks';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { LastEditedByUserField } from '@/features/payload-cms/payload-cms/shared-fields/last-edited-by-user-field';
import { permissionsField } from '@/features/payload-cms/payload-cms/shared-fields/permissions-field';
import { buildDocumentContentDisposition } from '@/features/payload-cms/payload-cms/utils/document-download-name';
import { isCountedDocumentDownload } from '@/features/payload-cms/payload-cms/utils/document-download-tracking';
import {
  flushPageCacheOnChange,
  flushPageCacheOnDelete,
} from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import prisma from '@/lib/db/prisma';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type { BaseFilter, CollectionConfig, UploadConfig } from 'payload';

const isEnabledLocale = (locale: string | undefined): locale is Locale =>
  locale !== undefined && i18nConfig.locales.includes(locale);

const getLoggedInUserId = async (): Promise<string | undefined> => {
  const { getCachedSession } = await import('@/utils/auth');
  const { isValidNextAuthUser } = await import('@/utils/auth-helpers');
  const session = await getCachedSession();
  const user = session?.user;
  return isValidNextAuthUser(user) ? user.uuid : undefined;
};

/**
 * Names the served file after the display name in the requested locale and records the download.
 * It only sets a header and returns nothing, so the S3 storage handler registered after it still
 * serves the file.
 */
const nameAndRecordDownload: NonNullable<UploadConfig['handlers']>[number] = async (
  request,
  { headers, params },
) => {
  // the doc Payload hands to handlers is raw (all locales) and absent when access returns true
  const locale = isEnabledLocale(request.locale) ? request.locale : LOCALE.DE;
  try {
    const { docs } = await request.payload.find({
      collection: 'documents',
      where: { filename: { equals: params.filename } },
      locale,
      select: { title: true },
      limit: 1,
      depth: 0,
      pagination: false,
      // read access was already checked by Payload before any handler runs
      overrideAccess: true,
    });
    const document = docs[0];

    if (
      document !== undefined &&
      isCountedDocumentDownload(request.headers, request.searchParams)
    ) {
      const userId = await getLoggedInUserId();
      // not awaited, the visitor should not wait for the statistics
      prisma.documentDownload
        .create({
          data: { documentId: document.id, locale, ...(userId === undefined ? {} : { userId }) },
        })
        .catch((error: unknown) => {
          request.payload.logger.warn({ err: error, msg: 'Could not record document download' });
        });
    }

    const contentDisposition = buildDocumentContentDisposition(document?.title, params.filename);
    if (headers !== undefined && contentDisposition !== undefined) {
      headers.set('Content-Disposition', contentDisposition);
    }
  } catch (error) {
    // the file is still served, only under its stored name
    request.payload.logger.warn({ err: error, msg: 'Could not resolve document display name' });
  }
};

/**
 * Narrows the list to linked or unlinked documents. Imported on use, because the usage scan reaches
 * the route table and with it the page layouts and this collection.
 */
const filterByUsage: BaseFilter = async (arguments_) => {
  const { filterDocumentsByUsage } =
    await import('@/features/payload-cms/payload-cms/utils/find-document-usages');
  return filterDocumentsByUsage(arguments_);
};

export const DocumentsCollection: CollectionConfig = {
  slug: 'documents',
  folders: true,
  endpoints: [
    { path: '/direct-upload', method: 'post', handler: startDocumentUploadHandler },
    { path: '/direct-upload/finish', method: 'post', handler: finishDocumentUploadHandler },
    { path: '/direct-upload/abort', method: 'post', handler: abortDocumentUploadHandler },
  ],
  hooks: {
    beforeOperation: [refuseDuplicatingLargeFile, prepareDirectUpload],
    beforeChange: [refuseTakenFilename, dropOutdatedPreview],
    afterError: [cleanUpRefusedUpload, explainMissingUpload],
    afterChange: [flushPageCacheOnChange, refreshPreview],
    afterDelete: [flushPageCacheOnDelete, deletePreviewsOfDocument],
  },

  labels: {
    singular: {
      en: 'Document',
      de: 'Dokument',
      fr: 'Document',
    },
    plural: {
      en: 'Documents',
      de: 'Dokumente',
      fr: 'Documents',
    },
  },
  admin: {
    group: AdminPanelDashboardGroups.WebpageMedia.label,
    groupBy: true,
    /** this is broken with our localized versions */
    disableCopyToLocale: true,
    hidden: shouldHideInAdminPanel,
    baseFilter: filterByUsage,
    components: {
      beforeListTable: [
        '@/features/payload-cms/payload-cms/components/document-usage-filter#DocumentUsageFilter',
      ],
    },
  },
  access: {
    read: canAccessDocuments,
    update: hasAdminOrWebAccess,
    create: canUploadMedia,
    delete: hasAdminOrWebAccess,
  },
  fields: [
    {
      name: 'title',
      label: {
        en: 'Display Name',
        de: 'Anzeigename',
        fr: 'Nom affiché',
      },
      type: 'text',
      localized: true,
      admin: {
        description: {
          en: 'Shown to visitors instead of the file name. Leave empty to show the file name.',
          de: 'Wird Besuchenden anstelle des Dateinamens angezeigt. Leer lassen, um den Dateinamen anzuzeigen.',
          fr: 'Affiché aux visiteurs à la place du nom de fichier. Laisser vide pour afficher le nom de fichier.',
        },
      },
    },
    {
      name: 'internalDescription',
      label: {
        en: 'Internal Description',
        de: 'Interne Beschreibung',
        fr: 'Description interne',
      },
      type: 'text',
      admin: {
        description: {
          en: 'Example: for the newsletter',
          de: 'Beispiel: für im Newsletter',
          fr: 'Exemple: pour la newsletter',
        },
      },
    },
    {
      // written by the generatePdfThumbnail task alone: the edit form sends hidden fields along, and
      // one that was open while the preview changed would bring the old one back
      name: 'pdfThumbnailUrl',
      type: 'text',
      access: { create: () => false, update: () => false },
      admin: {
        hidden: true,
      },
    },
    {
      // filled by the extractPdfPages task, read by the site search for its Fundstellen
      name: 'pdfPages',
      type: 'array',
      admin: {
        hidden: true,
      },
      fields: [{ name: 'text', type: 'textarea' }],
    },
    {
      // the file pdfPages was read from, so a replaced file is read again
      name: 'pdfPagesSource',
      type: 'text',
      admin: {
        hidden: true,
      },
    },
    {
      name: 'downloads',
      label: {
        en: 'Downloads',
        de: 'Downloads',
        fr: 'Téléchargements',
      },
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: {
          Field:
            '@/features/payload-cms/payload-cms/components/document-downloads#DocumentDownloadsField',
          Cell: '@/features/payload-cms/payload-cms/components/document-downloads#DocumentDownloadsCell',
        },
      },
    },
    {
      name: 'usage',
      label: {
        en: 'Used in',
        de: 'Verwendet in',
        fr: 'Utilisé dans',
      },
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: {
          Field: '@/features/payload-cms/payload-cms/components/document-usage#DocumentUsageField',
          Cell: '@/features/payload-cms/payload-cms/components/document-usage#DocumentUsageCell',
        },
      },
    },
    permissionsField,
    LastEditedByUserField,
  ],
  upload: {
    handlers: [nameAndRecordDownload],
    adminThumbnail: ({ doc }) =>
      typeof doc['pdfThumbnailUrl'] === 'string' && doc['pdfThumbnailUrl'].length > 0
        ? doc['pdfThumbnailUrl']
        : false,
  },
};
