import { hasShownPicture } from '@/features/concepts/api/concept-text-changes';
import { isConceptKey } from '@/features/concepts/markdown/parse-topic';
import { canEditConcepts, hideConcepts } from '@/features/concepts/payload-cms/concept-access';
import { relationId } from '@/features/concepts/payload-cms/relation-id';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type {
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionBeforeOperationHook,
  CollectionConfig,
  PayloadRequest,
  TextFieldSingleValidation,
} from 'payload';
import { APIError } from 'payload';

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

/** The history shows old states of a page with their pictures, so those stay as they were. */
const refuseWhenShown = async (
  { payload, i18n }: PayloadRequest,
  { page: pageId, key }: { page?: unknown; key?: string },
): Promise<void> => {
  const { docs } = await payload.find({
    collection: 'concept-pages',
    where: { id: { equals: relationId(pageId) } },
    depth: 0,
    limit: 1,
    draft: false,
  });
  const [page] = docs;
  if (page === undefined || !(await hasShownPicture(payload, page, key ?? ''))) return;
  throw new APIError(
    getValidationMessage(i18n.language, {
      en: 'This picture was on the page and stays in its history. Upload a changed one under a new name.',
      de: 'Dieses Bild stand auf der Seite und bleibt in ihrem Verlauf. Lade ein geändertes unter einem neuen Namen hoch.',
      fr: 'Cette image figurait sur la page et reste dans son historique. Téléverse une version modifiée sous un nouveau nom.',
    }),
    409,
    undefined,
    true,
  );
};

const keepShownFile: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const stored = originalDoc as { page?: unknown; key?: string; filename?: string } | undefined;
  const { page, key, filename } = data as { page?: unknown; key?: string; filename?: string };
  if (stored === undefined) return data;
  const isSame =
    (page === undefined || relationId(page) === relationId(stored.page)) &&
    (key === undefined || key === stored.key) &&
    (filename === undefined || filename === stored.filename);
  if (!isSame) await refuseWhenShown(req, stored);
  return data;
};

const keepShownPicture: CollectionBeforeDeleteHook = async ({ id, req, context }) => {
  // set by `deleteConceptData`, which takes the history along
  if (context['deletesConceptPage'] === true) return;
  const image = await req.payload.findByID({ collection: 'concept-images', id, depth: 0 });
  await refuseWhenShown(req, image);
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
    beforeChange: [keepShownFile, setUid],
    beforeDelete: [keepShownPicture],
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
