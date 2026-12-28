import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { awaitMcpResponse } from '@/features/payload-cms/payload-cms/plugins/mcp/await-mcp-response';
import { campMapDescription } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-camp-map-description';
import {
  DELETE_PLACE_TOOL_NAME,
  deletePlaceTool,
  RENDER_MAP_TOOL_NAME,
  renderMapTool,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-camp-map-tools';
import { mcpKeyAccess } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-access';
import { rememberKeyAccessSettings } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import { withFullKeyUser } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-user';
import {
  createPublishingTool,
  PUBLISHING_TOOL_NAME,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-publishing-tool';
import { mcpRefusesIrreversibleWrites } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-refuse-irreversible-writes';
import { recordMcpEvent } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-telemetry';
import { mcpWritesDraftsOnly } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-writes-drafts-only';
import type { StaticTranslationString } from '@/types/types';
import { mcpPlugin } from '@payloadcms/plugin-mcp';
import type { CollectionConfig, Field, Plugin } from 'payload';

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
  label: Required<StaticTranslationString>;
  description: Required<StaticTranslationString>;
}

/** The checkboxes of our own tools on a key. */
const toolToggles: Record<string, ToolToggle> = {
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
 * The plugin adds one checkbox per custom tool and ticks it by default, which would hand the tool
 * to every existing key on deploy. Unticks it and gives it a readable label.
 *
 * The checkboxes sit inside a collapsible holding the `payload-mcp-tool` group, hence the walk.
 */
const toolTogglesOffByDefault = (field: Field): Field => {
  if (field.type === 'collapsible' || field.type === 'group') {
    return { ...field, fields: field.fields.map((child) => toolTogglesOffByDefault(child)) };
  }
  if (field.type !== 'checkbox') return field;
  const toggle = toolToggles[field.name];
  if (toggle === undefined) return field;
  return {
    ...field,
    defaultValue: false,
    label: toggle.label,
    admin: { ...field.admin, description: toggle.description },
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
  overrideAuth: (request, getDefaultMcpAccessSettings) =>
    rememberKeyAccessSettings(request, async (overrideApiKey) =>
      withFullKeyUser(request, await getDefaultMcpAccessSettings(overrideApiKey)),
    ),
  mcp: {
    tools: [
      createPublishingTool(['generic-page', 'forms', 'helper-jobs']),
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
        `\`${RENDER_MAP_TOOL_NAME}\` before you save it, if this key allows it.`,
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
 * revalidation from content hooks is applied (see `awaitMcpResponse`), with every write to a
 * collection with drafts saved as one (see `mcpWritesDraftsOnly`), and without the updates that
 * trash a document or change a whole live collection (see `mcpRefusesIrreversibleWrites`).
 */
export const mcpPluginConfiguration: Plugin = mcpRefusesIrreversibleWrites(
  mcpWritesDraftsOnly(awaitMcpResponse(configuredMcpPlugin)),
);
