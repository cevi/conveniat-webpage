import { environmentVariables } from '@/config/environment-variables';
import { checkConceptText } from '@/features/concepts/api/check-concept-text';
import { deleteConceptData, syncConceptItems } from '@/features/concepts/api/concept-items';
import { NOBODY, recordPageChange } from '@/features/concepts/api/concept-text-changes';
import { takeConceptLock } from '@/features/concepts/api/concept-version';
import { authorshipOf } from '@/features/concepts/api/entry-author';
import { CONCEPT_PATH } from '@/features/concepts/constants';
import type { StoredTopic } from '@/features/concepts/markdown/parse-page';
import { isConceptKey } from '@/features/concepts/markdown/parse-topic';
import { canEditConcepts, hideConcepts } from '@/features/concepts/payload-cms/concept-access';
import { ROLE_LABELS } from '@/features/payload-cms/payload-cms/access-rules/role-labels';
import { Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { ConceptPage } from '@/features/payload-cms/payload-types';
import { formatUserFullName } from '@/utils/format-user-name';
import type {
  ArrayFieldValidation,
  BasePayload,
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionAfterErrorHook,
  CollectionAfterOperationHook,
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionBeforeOperationHook,
  CollectionConfig,
  PayloadRequest,
  TextFieldSingleValidation,
  Where,
} from 'payload';
import { APIError } from 'payload';

/** A page that is being created has no id yet, and no variants either. */
const hasVariants = async (
  payload: BasePayload,
  id: number | string | undefined,
): Promise<boolean> => {
  if (id === undefined) return false;
  const { docs } = await payload.find({
    collection: 'concept-pages',
    where: { variantOf: { equals: id } },
    draft: true,
    depth: 0,
    limit: 1,
    pagination: false,
  });
  return docs.length > 0;
};

const validateSlug: TextFieldSingleValidation = (value, { req }) =>
  (typeof value === 'string' && isConceptKey(value)) ||
  getValidationMessage(req.i18n.language, {
    en: 'The address has lowercase letters, digits and hyphens, like sicherheit.',
    de: 'Die Adresse besteht aus Kleinbuchstaben, Zahlen und Bindestrichen, z.B. sicherheit.',
    fr: 'L’adresse contient des minuscules, des chiffres et des tirets, p. ex. sicherheit.',
  });

/**
 * Refuses to publish a text with a mistake in it, or one that lost a question with answers.
 * Payload skips it for a draft, which may hold anything.
 */
const validateTopics: ArrayFieldValidation = async (value, { id, data, req }) => {
  if (!Array.isArray(value)) return true;
  const problems = await checkConceptText(
    req.payload,
    id === undefined ? undefined : String(id),
    // the form sends the rows of the list as they are typed
    ((data as { topics?: unknown }).topics ?? value) as StoredTopic[],
  );
  if (problems.length === 0) return true;
  return problems.map(({ message }) => getValidationMessage(req.i18n.language, message)).join(' ');
};

const LOCK_CONTEXT = 'releaseConceptLock';
const LOCK_ATTEMPTS = 20;
const LOCK_RETRY_MS = 150;

/**
 * Lets nobody change the text on the page while it is saved here. A change there takes a moment
 * only, so the save waits for it.
 */
const lockPage = async (request: PayloadRequest, slug: string): Promise<void> => {
  for (let attempt = 1; attempt <= LOCK_ATTEMPTS; attempt += 1) {
    const release = await takeConceptLock(slug);
    if (release !== undefined) {
      request.context[LOCK_CONTEXT] = release;
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_MS));
  }
  throw new APIError(
    getValidationMessage(request.i18n.language, {
      en: 'Somebody is changing this page right now. Try again in a moment.',
      de: 'Jemand ändert diese Seite gerade. Versuche es gleich noch einmal.',
      fr: 'Quelqu’un modifie cette page en ce moment. Réessaie dans un instant.',
    }),
    409,
    undefined,
    true,
  );
};

const unlockPage = async ({ context }: Pick<PayloadRequest, 'context'>): Promise<void> => {
  const release = context[LOCK_CONTEXT] as (() => Promise<void>) | undefined;
  if (release === undefined) return;
  delete context[LOCK_CONTEXT];
  await release();
};

const unlockAfterSaving: CollectionAfterOperationHook = async ({ req, result }) => {
  await unlockPage(req);
  return result;
};

const unlockAfterError: CollectionAfterErrorHook = ({ req }) => unlockPage(req);

/**
 * The text changes on the page while the form here is open, and saving the form would put the old
 * one back. The form sends along the date of the version it was opened with.
 */
const refuseStaleForm: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation !== 'update' || req.context['holdsConceptLock'] === true) return;
  const { id, data } = args as { id?: string; data?: { publishedAt?: unknown; topics?: unknown } };
  if (id === undefined || data?.topics === undefined || data.publishedAt === undefined) return;
  const findNewest = async (): Promise<ConceptPage | undefined> => {
    const { docs } = await req.payload.find({
      collection: 'concept-pages',
      where: { id: { equals: id } },
      depth: 0,
      limit: 1,
      draft: true,
    });
    return docs[0];
  };
  const page = await findNewest();
  if (page === undefined) return;
  await lockPage(req, page.slug);
  const newest = await findNewest();
  const current = newest?.publishedAt;
  const isCurrent =
    typeof current !== 'string' ||
    (typeof data.publishedAt === 'string' && Date.parse(data.publishedAt) >= Date.parse(current));
  if (isCurrent) return;
  await unlockPage(req);
  throw new APIError(
    getValidationMessage(req.i18n.language, {
      en: 'The text was changed on the page in the meantime. Copy what you wrote and reload.',
      de: 'Der Text wurde inzwischen auf der Seite geändert. Kopiere, was du geschrieben hast, und lade neu.',
      fr: 'Le texte a été modifié sur la page entre-temps. Copie ce que tu as écrit et recharge.',
    }),
    409,
    undefined,
    true,
  );
};

const LIVE_CONTEXT = 'liveConceptBefore';

/** What the readers see or last saw of a page, or undefined when it was never published. */
const findLive = async (request: PayloadRequest, id: string): Promise<ConceptPage | undefined> => {
  const { docs } = await request.payload.find({
    collection: 'concept-pages',
    where: { id: { equals: id } },
    depth: 0,
    limit: 1,
    draft: false,
    req: request,
  });
  return typeof docs[0]?.publishedAt === 'string' ? docs[0] : undefined;
};

const rememberLive: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const { id } = (originalDoc ?? {}) as { id?: string };
  const live = id === undefined ? undefined : await findLive(req, id);
  // only now, as Payload puts another context on the request when it is used to read something
  req.context[LIVE_CONTEXT] = live;
  return data;
};

/**
 * Whoever publishes a page is in its history, like whoever changes the text on it. A save as a draft
 * changes nothing here, as it leaves the live document as it was.
 */
const recordPublishing: CollectionAfterChangeHook = async ({ doc, req }) => {
  const { id } = doc as { id: string };
  const before = req.context[LIVE_CONTEXT] as ConceptPage | undefined;
  delete req.context[LIVE_CONTEXT];
  const after = await findLive(req, id);
  if (after === undefined) return;
  const { user } = req;
  let authorship = NOBODY;
  if (user) {
    const { fullName, nickname } = user as { fullName?: string | null; nickname?: string | null };
    const name = formatUserFullName(fullName, nickname);
    authorship = authorshipOf({
      viewer: { kind: 'user', userId: String(user.id), name, isFullAdmin: true },
      name,
      isViaMcp: req.context['isViaMcp'] === true,
    });
  }
  await recordPageChange(req.payload, { pageId: id, before, after }, authorship);
};

/** The date a page shows as its version is when its text was last published. */
const datePublishing: CollectionBeforeChangeHook = ({ data }) =>
  (data as { _status?: string })._status === 'published'
    ? { ...data, publishedAt: new Date().toISOString() }
    : data;

/** Gives the questions and tasks that are new on the published page their number and their place. */
const syncItems: CollectionAfterChangeHook = async ({ doc, req }) => {
  const page = doc as { id: string; _status?: string; topics?: StoredTopic[] };
  if (page._status === 'published') await syncConceptItems(req.payload, page);
  return page;
};

/** Answers are kept: a page that has some is taken offline by unpublishing it. */
const refuseWithAnswers: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const { totalDocs } = await req.payload.count({
    collection: 'concept-feedback',
    where: { page: { equals: id } },
  });
  if (totalDocs > 0) {
    throw new APIError(
      getValidationMessage(req.i18n.language, {
        en: 'This page has answers and cannot be deleted. Unpublish it instead.',
        de: 'Diese Seite hat Antworten und kann nicht gelöscht werden. Nimm sie stattdessen offline.',
        fr: 'Cette page a des réponses et ne peut pas être supprimée. Dépublie-la plutôt.',
      }),
      409,
      undefined,
      true,
    );
  }
  await deleteConceptData(req.payload, String(id));
};

/** An answer that was written between the check above and now belongs to nothing any more. */
const deleteLateAnswers: CollectionAfterDeleteHook = async ({ id, req }) => {
  await req.payload.delete({ collection: 'concept-feedback', where: { page: { equals: id } } });
};

/**
 * The concept pages at `/konzepte/<slug>`, on which a Ressort reads what the app does for it and
 * answers questions. One document per page, in German only, with its text as Markdown per topic;
 * `mcp/concept-format.ts` describes the format. Drafts are Payload's own and not saved while
 * somebody types, so every version is one somebody meant to save.
 */
export const ConceptPagesCollection: CollectionConfig = {
  slug: 'concept-pages',
  labels: {
    singular: { en: 'Concept page', de: 'Konzept-Seite', fr: 'Page de concept' },
    plural: { en: 'Concept pages', de: 'Konzept-Seiten', fr: 'Pages de concept' },
  },
  admin: {
    group: AdminPanelDashboardGroups.BackofficeConcepts.label,
    hidden: hideConcepts,
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'audience', '_status', 'publishedAt'],
    preview: (document_) =>
      typeof document_['slug'] === 'string' && document_['slug'] !== ''
        ? `${environmentVariables.APP_HOST_URL}${CONCEPT_PATH}/${document_['slug']}?preview=true`
        : null,
  },
  access: {
    read: canEditConcepts,
    create: canEditConcepts,
    update: canEditConcepts,
    delete: canEditConcepts,
    readVersions: canEditConcepts,
  },
  // a copy would have the address of the original
  disableDuplicate: true,
  versions: { drafts: true, maxPerDoc: 200 },
  hooks: {
    beforeOperation: [refuseStaleForm],
    beforeChange: [rememberLive, datePublishing],
    afterChange: [recordPublishing, syncItems],
    beforeDelete: [refuseWithAnswers],
    afterDelete: [deleteLateAnswers],
    afterOperation: [unlockAfterSaving],
    afterError: [unlockAfterError],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      label: { en: 'Title', de: 'Titel', fr: 'Titre' },
      required: true,
    },
    {
      name: 'topics',
      type: 'array',
      label: { en: 'Topics', de: 'Themen', fr: 'Thèmes' },
      labels: {
        singular: { en: 'Topic', de: 'Thema', fr: 'Thème' },
        plural: { en: 'Topics', de: 'Themen', fr: 'Thèmes' },
      },
      validate: validateTopics,
      admin: {
        initCollapsed: true,
        components: {
          RowLabel: '@/features/concepts/payload-cms/components/concept-topic-row-label',
        },
      },
      fields: [
        {
          name: 'key',
          type: 'text',
          label: { en: 'Key', de: 'Schlüssel', fr: 'Clé' },
          required: true,
          admin: {
            description: {
              en: 'Links to the topic use it, so it stays the same when the title changes.',
              de: 'Links auf das Thema benutzen ihn, darum bleibt er gleich, wenn der Titel ändert.',
              fr: 'Les liens vers le thème l’utilisent, elle reste donc la même si le titre change.',
            },
          },
        },
        {
          name: 'markdown',
          type: 'textarea',
          label: { en: 'Text (Markdown)', de: 'Text (Markdown)', fr: 'Texte (Markdown)' },
          required: true,
          admin: {
            rows: 18,
            description: {
              en: 'Starts with “## Title”. Blocks: :::bilder, :::frage{#key}, :::aufgabe{#key}, :::schritte, :::ablauf and :::uns, each closed with :::',
              de: 'Beginnt mit «## Titel». Blöcke: :::bilder, :::frage{#schluessel}, :::aufgabe{#schluessel}, :::schritte, :::ablauf und :::uns, jeder mit ::: abgeschlossen',
              fr: 'Commence par « ## Titre ». Blocs : :::bilder, :::frage{#cle}, :::aufgabe{#cle}, :::schritte, :::ablauf et :::uns, chacun fermé par :::',
            },
          },
        },
        {
          name: 'archived',
          type: 'checkbox',
          label: { en: 'Archived', de: 'Archiviert', fr: 'Archivé' },
          admin: {
            description: {
              en: 'Takes the topic off the page. Its answers are kept.',
              de: 'Nimmt das Thema von der Seite. Die Antworten dazu bleiben gespeichert.',
              fr: 'Retire le thème de la page. Les réponses sont conservées.',
            },
          },
        },
      ],
    },
    {
      name: 'slug',
      type: 'text',
      label: { en: 'Address', de: 'Adresse', fr: 'Adresse' },
      required: true,
      unique: true,
      validate: validateSlug,
      admin: {
        position: 'sidebar',
        description: {
          en: 'The page is at /konzepte/ followed by this name.',
          de: 'Die Seite steht unter /konzepte/ und diesem Namen.',
          fr: 'La page se trouve sous /konzepte/ suivi de ce nom.',
        },
      },
    },
    {
      name: 'audience',
      type: 'select',
      hasMany: true,
      label: { en: 'Who sees the page', de: 'Wer die Seite sieht', fr: 'Qui voit la page' },
      options: Object.values(Roles)
        .filter((role) => role !== Roles.FullAdmin)
        .map((role) => ({ value: role, label: { ...ROLE_LABELS[role] } })),
      admin: {
        position: 'sidebar',
        description: {
          en: 'Whoever has one of these roles reads and answers it. Full admins see every page.',
          de: 'Wer eine dieser Rollen hat, liest die Seite und antwortet. Admins sehen jede Seite.',
          fr: 'Qui a un de ces rôles lit la page et répond. Les admins voient toutes les pages.',
        },
      },
    },
    {
      name: 'variantOf',
      type: 'relationship',
      relationTo: 'concept-pages',
      label: { en: 'Variant of', de: 'Variante von', fr: 'Variante de' },
      // all variants belong to one page, so a variant has none of its own, and a page that has
      // some can not become one
      filterOptions: async ({ id, req }): Promise<boolean | Where> =>
        (await hasVariants(req.payload, id))
          ? false
          : { and: [{ variantOf: { exists: false } }, { id: { not_equals: id } }] },
      admin: {
        position: 'sidebar',
        description: {
          en: 'Both pages get a switch at the top. Each keeps its own text, questions and answers, and only those who may see both see the switch.',
          de: 'Beide Seiten erhalten oben einen Umschalter. Jede behält ihren eigenen Text, ihre Fragen und Antworten. Den Umschalter sieht nur, wer beide Seiten sehen darf.',
          fr: 'Les deux pages reçoivent un sélecteur en haut. Chacune garde son texte, ses questions et ses réponses. Seules les personnes qui ont accès aux deux pages voient le sélecteur.',
        },
      },
    },
    {
      name: 'variantLabel',
      type: 'text',
      maxLength: 30,
      label: { en: 'Name in the switch', de: 'Name im Umschalter', fr: 'Nom dans le sélecteur' },
      admin: {
        position: 'sidebar',
        description: {
          en: 'A few words, like “Deliveries only”. Without it the switch shows the title.',
          de: 'Wenige Wörter, z.B. «Nur Lieferungen». Ohne Namen zeigt der Umschalter den Titel.',
          fr: 'Quelques mots, p. ex. « Livraisons seulement ». Sans nom, le sélecteur affiche le titre.',
        },
      },
    },
    {
      name: 'textLocked',
      type: 'checkbox',
      label: { en: 'Text is final', de: 'Text ist abgeschlossen', fr: 'Le texte est définitif' },
      admin: {
        position: 'sidebar',
        description: {
          en: 'Whoever sees the page can change its text there, guests included. With this tick only full admins can. Answers and comments stay open.',
          de: 'Wer die Seite sieht, kann ihren Text dort ändern, auch Gäste. Mit diesem Häkchen können es nur noch Admins. Antworten und Kommentare bleiben offen.',
          fr: 'Qui voit la page peut y modifier le texte, les invités aussi. Avec cette coche, seuls les admins le peuvent. Les réponses et commentaires restent ouverts.',
        },
      },
    },
    {
      name: 'publishedAt',
      type: 'date',
      label: { en: 'Version of', de: 'Version vom', fr: 'Version du' },
      admin: {
        position: 'sidebar',
        readOnly: true,
        date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd.MM.yyyy HH:mm' },
      },
    },
    {
      name: 'guestLinks',
      type: 'ui',
      admin: {
        disableListColumn: true,
        components: {
          Field: '@/features/concepts/payload-cms/components/concept-guest-links-field',
        },
      },
    },
  ],
};
