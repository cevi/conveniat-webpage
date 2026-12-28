import { environmentVariables } from '@/config/environment-variables';
import { CONCEPT_INSTRUCTIONS } from '@/features/concepts/mcp/concept-format';
import { conceptTools } from '@/features/concepts/mcp/concept-tools';
import {
  hasAccessToThisHelper,
  Roles,
  shouldHideInAdminPanelIfNotAdmin,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { awaitMcpResponse } from '@/features/payload-cms/payload-cms/plugins/mcp/await-mcp-response';
import { withFullKeyUser } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-user';
import {
  createPublishingTool,
  PUBLISHING_TOOL_NAME,
  rememberKeyAccessSettings,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-publishing-tool';
import { recordMcpEvent } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-telemetry';
import { mcpWritesDraftsOnly } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-writes-drafts-only';
import type { StaticTranslationString } from '@/types/types';
import { mcpPlugin } from '@payloadcms/plugin-mcp';
import type { CollectionConfig, DefaultValue, Field, Plugin } from 'payload';

/**
 * An MCP API key is a bearer token that lets an external LLM client read and write
 * CMS content on behalf of the user it is bound to, so minting, reading and revoking
 * keys is restricted to full admins — a step above the `hasAdminOrWebAccess` we use
 * for ordinary internal collections.
 *
 * The content operations themselves are still access-checked against the *key's* user
 * (the plugin runs every tool with `overrideAccess: false`), so a key never grants more
 * than its owner already has in the admin panel.
 */
const isFullAdmin = hasAccessToThisHelper({ requiredRoles: [Roles.FullAdmin] });

/** The group the plugin puts the checkboxes of custom tools in. */
const TOOL_GROUP_NAME = 'payload-mcp-tool';

/**
 * A key is nearly always minted for the admin creating it, so prefill the owner instead
 * of making them pick themselves out of a relationship list holding every CeviDB account.
 * The field stays editable, so a key can still be issued on someone else's behalf.
 */
const defaultToCurrentUser: DefaultValue = ({ user }) => user?.id;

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
    `the user it belongs to. Copy the key before saving — it is shown only once.`,
  de:
    `Bearer-Tokens, mit denen ein MCP-Client (Claude, Cursor, …) Inhalte lesen und ` +
    `bearbeiten kann. Alle Berechtigungen unten sind deaktiviert, bis du sie anhakst, ` +
    `und ein Schlüssel kann nie mehr als die Person, der er gehört. ` +
    `Schlüssel vor dem Speichern kopieren — er wird nur einmal angezeigt.`,
  fr:
    `Jetons Bearer qui permettent à un client MCP (Claude, Cursor, …) de lire et de ` +
    `modifier du contenu. Toutes les capacités ci-dessous sont désactivées tant ` +
    `que vous ne les cochez pas, et une clé ne peut jamais faire plus ` +
    `que la personne à qui elle appartient. Copiez la clé avant d'enregistrer — ` +
    `elle n'est affichée qu'une seule fois.`,
};

const userFieldDescription = {
  en:
    'The user this key acts as. Every read and write the MCP client makes is checked ' +
    "against this user's roles, so the key inherits their permissions — and nothing more. " +
    'Defaults to you.',
  de:
    'Die Person, in deren Namen der Schlüssel handelt. Jeder Lese- und Schreibzugriff des ' +
    'MCP-Clients wird gegen ihre Rollen geprüft; der Schlüssel erbt also genau ihre ' +
    'Berechtigungen — nicht mehr. Standardmässig du selbst.',
  fr:
    "L'utilisateur au nom duquel la clé agit. Chaque lecture et écriture du client MCP est " +
    'vérifiée avec ses rôles : la clé hérite donc de ses permissions, et de rien de plus. ' +
    'Par défaut, vous-même.',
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
      en: 'Reads answers, picture comments and ticks, with the full names of their authors.',
      de: 'Liest Antworten, Bildkommentare und Häkchen, mit den vollen Namen der Personen.',
      fr: 'Lit réponses, commentaires et coches, avec les noms complets de leurs auteurs.',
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
      en: 'Exports a concept page as a PDF, answers and names included.',
      de: 'Exportiert eine Konzept-Seite als PDF, mit Antworten und Namen.',
      fr: 'Exporte une page de concept en PDF, réponses et noms compris.',
    },
    isHidden: areConceptsHidden,
  },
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
 * keys are managed in the admin panel under the `MCP API Keys` collection, where an admin
 * can additionally allow or disallow every single capability enabled below, per key.
 *
 * Only the collections requested are exposed: `forms` (the form builder), `generic-page`
 * and `helper-jobs`. `delete` is deliberately left off for all — a deletion through an MCP
 * client is irreversible and cannot be reviewed like a draft can. Flip the flag here if
 * that is ever wanted; the per-key toggles only appear for capabilities enabled here.
 *
 * On top of that, `setPublishingStatus` publishes and unpublishes documents of these
 * collections (see `createPublishingTool`), and the tools of `conceptTools` read and write the
 * concept pages. The generated tools are not used for those: they send a whole page for one
 * changed word. Each tool is off per key until an admin ticks it.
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
        'settings and emails. The title is an internal name, one for all languages: writing it ' +
        'in any locale changes it for every locale. Does not expose the submitted answers.',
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
  },
  overrideAuth: (request, getDefaultMcpAccessSettings) =>
    rememberKeyAccessSettings(request, async (overrideApiKey) =>
      withFullKeyUser(request, await getDefaultMcpAccessSettings(overrideApiKey)),
    ),
  mcp: {
    tools: [
      createPublishingTool(['generic-page', 'forms', 'helper-jobs', 'concept-pages']),
      ...conceptTools,
    ],
    // which method and tool each request ran, on its span (see `recordMcpEvent`)
    handlerOptions: { onEvent: recordMcpEvent },
    serverOptions: {
      instructions:
        'This server exposes the content of the conveniat27 website (a Payload CMS). ' +
        'Content is localized: pass an explicit `locale` (de, fr or en) when reading or ' +
        'writing, otherwise the default locale (de) is used. Every collection is ' +
        'draft-enabled: creates and updates are saved as drafts and need to be published ' +
        `before they go live, either by an editor or, if this key allows it, with the ` +
        `\`${PUBLISHING_TOOL_NAME}\` tool.` +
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
      hidden: shouldHideInAdminPanelIfNotAdmin,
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
              defaultValue: defaultToCurrentUser,
            }
          : toolTogglesOffByDefault(field),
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
    access: {
      read: isFullAdmin,
      create: isFullAdmin,
      update: isFullAdmin,
      delete: isFullAdmin,
      unlock: isFullAdmin,
    },
  }),
});

/**
 * The configured plugin, with its endpoint made to wait for the tool call so cache
 * revalidation from content hooks is applied (see `awaitMcpResponse`), and with every write
 * saved as a draft (see `mcpWritesDraftsOnly`).
 */
export const mcpPluginConfiguration: Plugin = mcpWritesDraftsOnly(
  awaitMcpResponse(configuredMcpPlugin),
);
