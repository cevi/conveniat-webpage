import { isConceptKey } from '@/features/concepts/markdown/parse-topic';
import { canEditConcepts, hideConcepts } from '@/features/concepts/payload-cms/concept-access';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type {
  CollectionBeforeChangeHook,
  CollectionBeforeOperationHook,
  CollectionConfig,
  TextFieldSingleValidation,
} from 'payload';

export const conceptImageUid = (pageId: string, key: string): string => `${pageId}/${key}`;

/** Names the stored file at random, so its name says nothing about the page it belongs to. */
const randomizeFilename: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if ((operation !== 'create' && operation !== 'update') || req.file === undefined) return args;
  const extension = /\.([a-z0-9]{1,5})$/i.exec(req.file.name)?.[1]?.toLowerCase();
  req.file.name = `concept-${crypto.randomUUID()}${extension === undefined ? '' : `.${extension}`}`;
  return args;
};

/** One picture per name and page: the unique `uid` is the page with the name. */
const setUid: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const stored = originalDoc as { page?: unknown; key?: string } | undefined;
  const { page, key } = data as { page?: unknown; key?: string };
  return {
    ...data,
    uid: conceptImageUid(relationId(page ?? stored?.page), key ?? stored?.key ?? ''),
  };
};

const validateKey: TextFieldSingleValidation = (value, { req }) =>
  (typeof value === 'string' && isConceptKey(value)) ||
  getValidationMessage(req.i18n.language, {
    en: 'A name has lowercase letters, digits and hyphens, like warnung-start.',
    de: 'Ein Name besteht aus Kleinbuchstaben, Zahlen und Bindestrichen, z.B. warnung-start.',
    fr: 'Un nom contient des minuscules, des chiffres et des tirets, p. ex. warnung-start.',
  });

const sizeName = ({ sizeName: name, extension }: { sizeName: string; extension: string }): string =>
  `concept-${crypto.randomUUID()}-${name}.${extension}`;

/**
 * The pictures of the concept pages, apart from the public images of the website. Payload serves
 * their files to full admins only; everybody else gets them from `/api/concepts/<slug>/images`,
 * which asks who may see the page.
 */
export const ConceptImagesCollection: CollectionConfig = {
  slug: 'concept-images',
  labels: {
    singular: { en: 'Concept picture', de: 'Konzept-Bild', fr: 'Image de concept' },
    plural: { en: 'Concept pictures', de: 'Konzept-Bilder', fr: 'Images de concept' },
  },
  admin: {
    group: AdminPanelDashboardGroups.BackofficeConcepts.label,
    hidden: hideConcepts,
    useAsTitle: 'key',
    defaultColumns: ['key', 'page', 'updatedAt'],
  },
  access: {
    read: canEditConcepts,
    create: canEditConcepts,
    update: canEditConcepts,
    delete: canEditConcepts,
  },
  hooks: {
    beforeOperation: [randomizeFilename],
    beforeChange: [setUid],
  },
  fields: [
    {
      name: 'page',
      type: 'relationship',
      relationTo: 'concept-pages',
      label: { en: 'Page', de: 'Seite', fr: 'Page' },
      required: true,
      index: true,
    },
    {
      name: 'key',
      type: 'text',
      label: { en: 'Name', de: 'Name', fr: 'Nom' },
      required: true,
      validate: validateKey,
      admin: {
        description: {
          en: 'The text shows the picture under this name: ![Caption](bild:name)',
          de: 'Der Text zeigt das Bild unter diesem Namen: ![Beschreibung](bild:name)',
          fr: 'Le texte affiche l’image sous ce nom : ![Légende](bild:nom)',
        },
      },
    },
    { name: 'uid', type: 'text', unique: true, admin: { hidden: true } },
  ],
  upload: {
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    adminThumbnail: 'thumb',
    disableLocalStorage: true,
    imageSizes: [
      {
        name: 'thumb',
        width: 320,
        formatOptions: { format: 'webp' },
        withoutEnlargement: true,
        generateImageName: sizeName,
      },
      {
        name: 'page',
        width: 1600,
        formatOptions: { format: 'webp' },
        withoutEnlargement: true,
        generateImageName: sizeName,
      },
    ],
  },
};
