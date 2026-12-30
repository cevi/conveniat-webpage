import type { Access, CollectionConfig, Config, Field, FieldAccess, Plugin } from 'payload';

/**
 * The only collections an MCP client can read: what it edits, and the content those point at.
 *
 * An MCP client hands what it reads to a language model outside our control, so nothing about a
 * person may reach it. Every other collection is closed, a new one included, whatever the rights of
 * the key's owner. Before you add one here, check that none of its fields says anything about a
 * person: the programme names organisers and responsible people, and the documents hold the text of
 * their PDFs, which is why both are missing.
 */
const COLLECTIONS_WITHOUT_PEOPLE: ReadonlySet<string> = new Set([
  'camp-map-annotations',
  'faq-categories',
  'forms',
  'generic-page',
  'helper-jobs',
  'images',
  'permissions',
  'problem-lists',
  'timeline',
  'timelineCategory',
]);

/** For a field that says something about a person in a collection an MCP client can read. */
export const notOverMcp: FieldAccess = ({ req }) => req.payloadAPI !== 'MCP';

const closedOverMcp =
  (rule: Access | undefined): Access =>
  (args) => {
    if (args.req.payloadAPI === 'MCP') return false;
    return rule === undefined ? Boolean(args.req.user) : rule(args);
  };

/**
 * Closes the fields that have a read rule of their own. Payload asks that rule instead of the one of
 * the collection when a client filters or sorts by a field of a related document, so a closed
 * collection alone still told whether an address was the one of the last editor.
 */
const closedFields = (fields: readonly Field[]): Field[] =>
  fields.map((field) => {
    const closed = { ...field };
    const read = 'access' in closed ? closed.access.read : undefined;
    if ('access' in closed && read !== undefined) {
      closed.access = {
        ...closed.access,
        read: (args): ReturnType<FieldAccess> => args.req.payloadAPI !== 'MCP' && read(args),
      };
    }
    if ('fields' in closed) closed.fields = closedFields(closed.fields);
    if (closed.type === 'tabs') {
      closed.tabs = closed.tabs.map((tab) => ({ ...tab, fields: closedFields(tab.fields) }));
    }
    if (closed.type === 'blocks') {
      closed.blocks = closed.blocks.map((block) => ({
        ...block,
        fields: closedFields(block.fields),
      }));
    }
    return closed;
  });

/**
 * Closes every collection but {@link COLLECTIONS_WITHOUT_PEOPLE} to the reads of an MCP client.
 *
 * The plugin has no tool for those collections, but the tools it has follow relationships and
 * joins with `depth`: reading a form brought the submitted answers along. Payload asks the rule of
 * the other collection on that way.
 *
 * @param plugin - the configured `mcpPlugin`
 * @returns the plugin, followed by the rule
 */
export const mcpHidesPeople =
  (plugin: Plugin): Plugin =>
  async (incomingConfig: Config): Promise<Config> => {
    const config = await plugin(incomingConfig);
    return {
      ...config,
      collections: (config.collections ?? []).map(
        (collection: CollectionConfig): CollectionConfig =>
          COLLECTIONS_WITHOUT_PEOPLE.has(collection.slug)
            ? collection
            : {
                ...collection,
                access: { ...collection.access, read: closedOverMcp(collection.access?.read) },
                fields: closedFields(collection.fields),
              },
      ),
    };
  };
