import type { CollectionBeforeOperationHook, CollectionConfig, Config, Plugin } from 'payload';
import { APIError } from 'payload';

/**
 * Refuses the updates of an MCP client that nobody could review or take back.
 *
 * - Moving a document to the trash. The update tools take `deletedAt` like any other field, so a
 *   key could delete without the tool for it (see `deletePlaceTool`).
 * - Changing many documents of a collection without drafts at once. Its writes are live
 *   immediately, and a `where` that matches too much would overwrite all of it.
 *
 * Only what the client asked for itself is refused: the tools run with `overrideAccess: false`,
 * the writes our own hooks make on the way do not.
 */
const refuseIrreversibleMcpWrites: CollectionBeforeOperationHook = ({
  args,
  collection,
  operation,
  overrideAccess,
  req,
}) => {
  if (req.payloadAPI !== 'MCP' || overrideAccess !== false) return args;
  if (operation !== 'create' && operation !== 'update') return args;

  const { data, id } = args as { data?: { deletedAt?: unknown }; id?: number | string };
  if (data?.deletedAt !== undefined && data.deletedAt !== null) {
    throw new APIError('An MCP client may not move documents to the trash.', 403);
  }
  if (operation === 'update' && id === undefined && !Boolean(collection.versions?.drafts)) {
    throw new APIError(
      `Changes to ${collection.slug} are live at once: update one document at a time, by id.`,
      403,
    );
  }
  return args;
};

/**
 * Adds {@link refuseIrreversibleMcpWrites} to every collection.
 *
 * @param plugin - the configured `mcpPlugin`
 * @returns the plugin, followed by the refusals
 */
export const mcpRefusesIrreversibleWrites =
  (plugin: Plugin): Plugin =>
  async (incomingConfig: Config): Promise<Config> => {
    const config = await plugin(incomingConfig);
    return {
      ...config,
      collections: (config.collections ?? []).map(
        (collection: CollectionConfig): CollectionConfig => ({
          ...collection,
          hooks: {
            ...collection.hooks,
            beforeOperation: [
              ...(collection.hooks?.beforeOperation ?? []),
              refuseIrreversibleMcpWrites,
            ],
          },
        }),
      ),
    };
  };
