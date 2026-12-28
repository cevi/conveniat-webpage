import { environmentVariables } from '@/config/environment-variables';
import { CONCEPT_INSTRUCTIONS } from '@/features/concepts/mcp/concept-format';
import { conceptTools } from '@/features/concepts/mcp/concept-tools';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { awaitMcpResponse } from '@/features/payload-cms/payload-cms/plugins/mcp/await-mcp-response';
import {
  announceMcpRequest,
  mcpRecordsFailures,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-audit-log';
import { campMapDescription } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-camp-map-description';
import {
  DELETE_PLACE_TOOL_NAME,
  deletePlaceTool,
  RENDER_MAP_TOOL_NAME,
  renderMapTool,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-camp-map-tools';
import { mcpHidesPeople } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-hides-people';
import { mcpKeyAccess } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-access';
import { rememberKeyAccessSettings } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import { withFullKeyUser } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-user';
import {
  createPublishingTool,
  PUBLISHING_TOOL_NAME,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-publishing-tool';
import { mcpRefusesIrreversibleWrites } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-refuse-irreversible-writes';
import { countIfRefused } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-refused-requests';
import { recordMcpEvent } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-telemetry';
import { mcpWritesDraftsOnly } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-writes-drafts-only';
import type { StaticTranslationString } from '@/types/types';
import { mcpPlugin } from '@payloadcms/plugin-mcp';
import type { CollectionConfig, Field, Plugin } from 'payload';

/** The group the plugin puts the checkboxes of custom tools in. */
const TOOL_GROUP_NAME = 'payload-mcp-tool';

/**
 * Shown above the list and on every key.
 *
 * Kept free of interpolated environment values on purpose: Payload copies admin
 * descriptions into `payload-types.ts` as JSDoc, so a host name from `APP_HOST_URL` would
 * make the generated file differ per environment and break CI's "types are up to date"
 * hash check. The connector URL is on each key instead, see `McpConnectorInstructions`.
 */
const apiKeyCollectionDescription = {
  en:
    `Bearer tokens that let an MCP client (Claude, Cursor, …) read and edit content. ` +
    `Every capability below is off until you tick it, and the key can never do more than ` +
    `the user it belongs to. You see and manage your own keys here; full admins see all of ` +
    `them. Copy the key before saving — it is shown only once.`,
  de:
    `Bearer-Tokens, mit denen ein MCP-Client (Claude, Cursor, …) Inhalte lesen und ` +
    `bearbeiten kann. Alle Berechtigungen unten sind deaktiviert, bis du sie anhakst, ` +
    `und ein Schlüssel kann nie mehr als die Person, der er gehört. Du siehst und verwaltest ` +
    `hier deine eigenen Schlüssel; Admins sehen alle. ` +
    `Schlüssel vor dem Speichern kopieren — er wird nur einmal angezeigt.`,
  fr:
    `Jetons Bearer qui permettent à un client MCP (Claude, Cursor, …) de lire et de ` +
    `modifier du contenu. Toutes les capacités ci-dessous sont désactivées tant ` +
    `que vous ne les cochez pas, et une clé ne peut jamais faire plus ` +
    `que la personne à qui elle appartient. Vous voyez et gérez ici vos propres clés ; les ` +
    `admins les voient toutes. Copiez la clé avant d'enregistrer — ` +
    `elle n'est affichée qu'une seule fois.`,
};

const userFieldDescription = {
  en:
    'The user this key acts as. Every read and write the MCP client makes is checked ' +
    "against this user's roles, so the key inherits their permissions — and nothing more. " +
    'A key always belongs to whoever created it.',
  de:
    'Die Person, in deren Namen der Schlüssel handelt. Jeder Lese- und Schreibzugriff des ' +
    'MCP-Clients wird gegen ihre Rollen geprüft; der Schlüssel erbt also genau ihre ' +
    'Berechtigungen — nicht mehr. Ein Schlüssel gehört immer der Person, die ihn erstellt hat.',
  fr:
    "L'utilisateur au nom duquel la clé agit. Chaque lecture et écriture du client MCP est " +
    'vérifiée avec ses rôles : la clé hérite donc de ses permissions, et de rien de plus. ' +
    'Une clé appartient toujours à la personne qui l’a créée.',
};

interface ToolToggle {
  label: StaticTranslationString;
  description: StaticTranslationString;
  /** whether the checkbox is left out, for a tool of a feature that is switched off */
  isHidden?: boolean;
}

const areConceptsHidden = !environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES;

/** How the checkbox of each of our own tools reads on a key, by the tool's name. */
const TOOL_TOGGLES: Record<string, ToolToggle> = {
  [PUBLISHING_TOOL_NAME]: {
    label: {
      en: 'Publish and unpublish',
      de: 'Veröffentlichen und unveröffentlichen',
      fr: 'Publier et dépublier',
    },
    description: {
      en:
        'Lets the client put drafts live and take documents offline, one locale at a time. ' +
        'Without it, everything the client writes waits as a draft for an editor.',
      de:
        'Erlaubt dem Client, Entwürfe live zu schalten und Dokumente offline zu nehmen, je ' +
        'Sprache einzeln. Ohne diese Berechtigung bleibt alles, was der Client schreibt, ein ' +
        'Entwurf, bis eine redaktionelle Person es veröffentlicht.',
      fr:
        'Permet au client de mettre des brouillons en ligne et de retirer des documents, ' +
        "langue par langue. Sans cette capacité, tout ce que le client écrit reste un brouillon jusqu'à " +
        "ce qu'une personne de la rédaction le publie.",
    },
  },
  [DELETE_PLACE_TOOL_NAME]: {
    label: {
      en: 'Camp map: delete places',
      de: 'Lagerplatzkarte: Orte löschen',
      fr: 'Carte du camp : supprimer des lieux',
    },
    description: {
      en:
        'Lets the client delete places one by one. A deleted place leaves the map in the app at ' +
        'once and goes to the trash, where it can be restored.',
      de:
        'Erlaubt dem Client, Orte einzeln zu löschen. Ein gelöschter Ort verschwindet sofort von ' +
        'der Karte in der App und liegt im Papierkorb, wo er sich wiederherstellen lässt.',
      fr:
        'Permet au client de supprimer des lieux un par un. Un lieu supprimé disparaît tout de ' +
        "suite de la carte de l'app et va à la corbeille, d'où il peut être restauré.",
    },
  },
  [RENDER_MAP_TOOL_NAME]: {
    label: {
      en: 'Camp map: show as a picture',
      de: 'Lagerplatzkarte: als Bild zeigen',
      fr: 'Carte du camp : afficher en image',
    },
    description: {
      en:
        'Lets the client look at the map, also with changes it has not saved yet. Needs “Find” on ' +
        'the camp map as well.',
      de:
        'Erlaubt dem Client, die Karte anzusehen, auch mit Änderungen, die er noch nicht ' +
        'gespeichert hat. Braucht zusätzlich «Find» bei der Lagerplatzkarte.',
      fr:
        "Permet au client de regarder la carte, même avec des modifications qu'il n'a pas encore " +
        'enregistrées. Nécessite aussi « Find » pour la carte du camp.',
    },
  },
  getConceptList: {
    label: { en: 'Concepts: list', de: 'Konzepte: auflisten', fr: 'Concepts : lister' },
    description: {
      en: 'Lists the concept pages with their open questions and tasks.',
      de: 'Listet die Konzept-Seiten mit offenen Fragen und Aufgaben auf.',
      fr: 'Liste les pages de concept avec leurs questions et tâches ouvertes.',
    },
    isHidden: areConceptsHidden,
  },
  getConcept: {
    label: { en: 'Concepts: read text', de: 'Konzepte: Text lesen', fr: 'Concepts : lire' },
    description: {
      en: 'Reads the text of a concept page, drafts included.',
      de: 'Liest den Text einer Konzept-Seite, auch Entwürfe.',
      fr: 'Lit le texte d’une page de concept, brouillons compris.',
    },
    isHidden: areConceptsHidden,
  },
  getConceptFeedback: {
    label: {
      en: 'Concepts: read answers',
      de: 'Konzepte: Antworten lesen',
      fr: 'Concepts : lire les réponses',
    },
    description: {
      en: 'Reads answers, picture comments and ticks, without the names of their authors.',
      de: 'Liest Antworten, Bildkommentare und Häkchen, ohne die Namen der Personen.',
      fr: 'Lit réponses, commentaires et coches, sans les noms de leurs auteurs.',
    },
    isHidden: areConceptsHidden,
  },
  updateConceptSection: {
    label: {
      en: 'Concepts: change text',
      de: 'Konzepte: Text ändern',
      fr: 'Concepts : modifier le texte',
    },
    description: {
      en: 'Creates and changes concept pages as drafts. With the publishing right above, the client can also put them live.',
      de: 'Erstellt und ändert Konzept-Seiten als Entwurf. Zusammen mit dem Veröffentlichen-Recht kann der Client sie auch live schalten.',
      fr: 'Crée et modifie des pages de concept comme brouillons. Avec le droit de publier, le client peut aussi les mettre en ligne.',
    },
    isHidden: areConceptsHidden,
  },
  createConceptImage: {
    label: {
      en: 'Concepts: upload pictures',
      de: 'Konzepte: Bilder hochladen',
      fr: 'Concepts : téléverser des images',
    },
    description: {
      en: 'Uploads pictures for a concept page.',
      de: 'Lädt Bilder für eine Konzept-Seite hoch.',
      fr: 'Téléverse des images pour une page de concept.',
    },
    isHidden: areConceptsHidden,
  },
  createConceptReply: {
    label: { en: 'Concepts: reply', de: 'Konzepte: antworten', fr: 'Concepts : répondre' },
    description: {
      en: 'Replies on a concept page, visible at once as “Claude für” with the name of the key’s owner.',
      de: 'Antwortet auf einer Konzept-Seite, sofort sichtbar als «Claude für» mit dem Namen der Person, der der Schlüssel gehört.',
      fr: 'Répond sur une page de concept, visible aussitôt comme « Claude für » suivi du nom de la personne à qui appartient la clé.',
    },
    isHidden: areConceptsHidden,
  },
  updateConceptItem: {
    label: {
      en: 'Concepts: settle questions',
      de: 'Konzepte: Fragen klären',
      fr: 'Concepts : clore des questions',
    },
    description: {
      en: 'Marks questions and picture comments as settled or opens them again, visible at once.',
      de: 'Markiert Fragen und Bildkommentare als geklärt oder öffnet sie wieder, sofort sichtbar.',
      fr: 'Marque des questions et commentaires comme réglés ou les rouvre, visible aussitôt.',
    },
    isHidden: areConceptsHidden,
  },
  exportConcept: {
    label: { en: 'Concepts: PDF', de: 'Konzepte: PDF', fr: 'Concepts : PDF' },
    description: {
      en: 'Exports a concept page as a PDF, without the answers.',
      de: 'Exportiert eine Konzept-Seite als PDF, ohne die Antworten.',
      fr: 'Exporte une page de concept en PDF, sans les réponses.',
    },
    isHidden: areConceptsHidden,
  },
};

const liveMapWritesDescription = {
  en:
    'The camp map has no drafts: whatever the client writes is on the map in the app at ' +
    'once. An earlier state can be restored under “Versions” of the place.',
  de:
    'Die Lagerplatzkarte kennt keine Entwürfe: Was der Client schreibt, steht sofort auf der ' +
    'Karte in der App. Ein früherer Stand lässt sich beim Ort unter «Versionen» wiederherstellen.',
  fr:
    'La carte du camp ne connaît pas de brouillons : ce que le client écrit apparaît tout de ' +
    "suite sur la carte de l'app. Un état antérieur peut être restauré sous « Versions » du lieu.",
};

/**
 * Says at the create and update checkbox of the camp map that these writes skip the drafts,
 * unlike those of every other collection on the key.
 */
const withLiveMapWritesWarning = (field: Field): Field => {
  if (field.type === 'collapsible') {
    return { ...field, fields: field.fields.map((child) => withLiveMapWritesWarning(child)) };
  }
  if (field.type !== 'group' || !('name' in field) || field.name !== 'campMapAnnotations') {
    return field;
  }
  return {
    ...field,
    fields: field.fields.map((child) =>
      child.type === 'checkbox' && (child.name === 'create' || child.name === 'update')
        ? { ...child, admin: { ...child.admin, description: liveMapWritesDescription } }
        : child,
    ),
  };
};

/**
 * The plugin adds one checkbox per custom tool and ticks it by default, which would hand every
 * tool of ours to every existing key on deploy. Untick them all, whether or not they have a text
 * here, and give them a readable label.
 *
 * The checkboxes sit inside a collapsible holding the `payload-mcp-tool` group, hence the walk.
 */
const toolTogglesOffByDefault = (field: Field, isTool = false): Field => {
  if (field.type === 'collapsible' || field.type === 'group') {
    const isToolGroup = 'name' in field && field.name === TOOL_GROUP_NAME;
    return {
      ...field,
      fields: field.fields.map((child) => toolTogglesOffByDefault(child, isToolGroup)),
    };
  }
  if (!isTool || field.type !== 'checkbox') return field;
  const toggle = TOOL_TOGGLES[field.name];
  return {
    ...field,
    defaultValue: false,
    ...(toggle === undefined ? {} : { label: toggle.label }),
    admin: {
      ...field.admin,
      ...(toggle === undefined ? {} : { description: toggle.description }),
      ...(toggle?.isHidden === true ? { hidden: true } : {}),
    },
  };
};

/**
 * Configuration for the Payload CMS MCP plugin.
 *
 * Exposes the CMS as an MCP server at `POST /api/mcp`, so MCP clients (Claude, Cursor, …)
 * can inspect and edit content. Requests must carry `Authorization: Bearer <api-key>`;
 * keys are managed in the admin panel under the `MCP API Keys` collection, where everybody who
 * can open it manages their own and ticks every single capability enabled below, per key.
 *
 * Only the collections requested are exposed: `forms` (the form builder), `generic-page`,
 * `helper-jobs` and `camp-map-annotations`. The plugin's own `delete` stays off for all: it deletes
 * for good, and takes a `where` that can match a whole collection.
 *
 * On top of that come our own tools, each off per key until somebody ticks it:
 * - `setPublishingStatus` publishes and unpublishes documents of the collections with drafts
 *   (see `createPublishingTool`).
 * - `deleteCampMapPlace` moves one place of the camp map to the trash (see `deletePlaceTool`).
 * - `renderCampMap` answers with a picture of the camp map (see `renderMapTool`).
 * - the tools of `conceptTools` read and write the concept pages. The generated tools are not used
 *   for those: they send a whole page for one changed word.
 *
 * `camp-map-annotations` has no drafts, so a write to it is live at once. The tools, the server
 * instructions and the checkboxes on the key all say so.
 *
 * @see https://payloadcms.com/docs/plugins/mcp
 */
const configuredMcpPlugin = mcpPlugin({
  collections: {
    'generic-page': {
      description:
        'Generic content pages of the conveniat27 website. Localized (de/fr/en) and ' +
        'versioned with drafts: created or updated documents stay unpublished until they ' +
        'are published. The page content lives in the ' +
        '`content` blocks field.',
      enabled: {
        create: true,
        delete: false,
        find: true,
        update: true,
      },
    },
    forms: {
      description:
        'Forms built with the Payload form builder (registration, feedback and contact ' +
        'forms of the conveniat27 website), including their fields, confirmation ' +
        'settings. The title is an internal name, one for all languages: writing it ' +
        'in any locale changes it for every locale. The emails of a form are shown without their ' +
        'addresses and are changed in the admin panel only: what you send for `emails` and ' +
        '`approvalEmails` in an update is ignored. Does not expose the submitted answers.',
      enabled: {
        create: true,
        delete: false,
        find: true,
        update: true,
      },
    },
    'helper-jobs': {
      description:
        'Helper jobs (Helfendenjobs) that people can sign up for through the helper ' +
        'registration forms: title, description, ressort, date range, quota and ' +
        'prerequisites. Title, description and prerequisites are localized (de/fr/en) and ' +
        'versioned with drafts: created or updated jobs stay unpublished until they are ' +
        'published. Does not expose who signed up.',
      enabled: {
        create: true,
        delete: false,
        find: true,
        update: true,
      },
    },
    'camp-map-annotations': {
      description: campMapDescription,
      enabled: {
        create: true,
        delete: false,
        find: true,
        update: true,
      },
    },
  },
  overrideAuth: async (request, getDefaultMcpAccessSettings) => {
    const settings = await countIfRefused(request, async () =>
      rememberKeyAccessSettings(request, async (overrideApiKey) =>
        withFullKeyUser(request, await getDefaultMcpAccessSettings(overrideApiKey)),
      ),
    );
    await announceMcpRequest(request, settings.user);
    return settings;
  },
  mcp: {
    tools: [
      createPublishingTool(['generic-page', 'forms', 'helper-jobs', 'concept-pages']),
      ...conceptTools,
      deletePlaceTool,
      renderMapTool,
    ],
    // which method and tool each request ran, on its span (see `recordMcpEvent`)
    handlerOptions: { onEvent: recordMcpEvent },
    serverOptions: {
      instructions:
        'This server exposes the content of the conveniat27 website (a Payload CMS). ' +
        'Content is localized: pass an explicit `locale` (de, fr or en) when reading or ' +
        'writing, otherwise the default locale (de) is used. Creates and ' +
        'updates of pages, forms and helper jobs are saved as drafts and need to be published ' +
        `before they go live, either by an editor or, if this key allows it, with the ` +
        `\`${PUBLISHING_TOOL_NAME}\` tool. The camp map (camp-map-annotations) has no ` +
        `drafts: what you write there is live in the app at once. Look at a change with ` +
        `\`${RENDER_MAP_TOOL_NAME}\` before you save it, if this key allows it. ` +
        'Nothing here tells you about a person: submitted answers, users and email addresses are ' +
        'left out, so send the user to the admin panel for those.' +
        (environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES ? CONCEPT_INSTRUCTIONS : ''),
      serverInfo: {
        name: 'conveniat27 CMS',
        version: '1.0.0',
      },
    },
  },

  /**
   * The plugin appends its API key collection *inside* `buildConfig`, i.e. after
   * `buildSecureConfig` has applied our default access rules to every collection. Without
   * this override the collection would fall back to Payload's default access, which grants
   * every logged-in user access — and in this project every CeviDB account can log in.
   */
  overrideApiKeyCollection: (collection: CollectionConfig): CollectionConfig => ({
    ...collection,
    labels: {
      singular: {
        en: 'MCP API Key',
        de: 'MCP-API-Schlüssel',
        fr: 'Clé API MCP',
      },
      plural: {
        en: 'MCP API Keys',
        de: 'MCP-API-Schlüssel',
        fr: 'Clés API MCP',
      },
    },
    admin: {
      ...collection.admin,
      description: apiKeyCollectionDescription,
      group: AdminPanelDashboardGroups.BackofficePeople.label,
      defaultColumns: ['label', 'user', 'description', 'updatedAt'],
    },
    // `admin` is replaced rather than spread: `RelationshipField` is a union over a single
    // vs. a multi `relationTo`, and spreading the old `admin` across both branches produces
    // a cross product TypeScript rejects. The plugin only puts `description` there, and that
    // is exactly what we are overwriting.
    fields: [
      ...collection.fields.map((field) =>
        field.type === 'relationship' && field.name === 'user'
          ? {
              ...field,
              admin: { description: userFieldDescription },
            }
          : withLiveMapWritesWarning(toolTogglesOffByDefault(field)),
      ),
      {
        name: 'connectorInstructions',
        type: 'ui',
        admin: {
          disableListColumn: true,
          components: {
            Field:
              '@/features/payload-cms/payload-cms/components/mcp-connector/mcp-connector-instructions',
          },
        },
      },
    ],
    access: mcpKeyAccess,
  }),
});

/**
 * The configured plugin, with its endpoint made to wait for the tool call so cache
 * revalidation from content hooks is applied (see `awaitMcpResponse`), with what failed in the
 * audit log (see `mcpRecordsFailures`), with every write to a collection with drafts saved as one
 * (see `mcpWritesDraftsOnly`), without the updates that trash a document or change a whole live
 * collection (see `mcpRefusesIrreversibleWrites`), and without anything about a person (see
 * `mcpHidesPeople`).
 */
export const mcpPluginConfiguration: Plugin = mcpHidesPeople(
  mcpRefusesIrreversibleWrites(
    mcpWritesDraftsOnly(mcpRecordsFailures(awaitMcpResponse(configuredMcpPlugin))),
  ),
);
