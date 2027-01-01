import { applyAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/apply-access-grants';
import {
  canOpenAdminPanel,
  hasAdminOrWebAccess,
  hasEditorialAccess,
  isEditor,
  isFullAdmin,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { auditLogPlugin } from '@/features/payload-cms/payload-cms/audit-log/audit-log-plugin';
import { stripControlCharactersPlugin } from '@/features/payload-cms/payload-cms/plugins/strip-control-characters-plugin';
import type {
  Access,
  CollectionBeforeOperationHook,
  CollectionConfig,
  Config,
  GlobalBeforeOperationHook,
  GlobalConfig,
  PayloadRequest,
  Plugin,
  SanitizedConfig,
} from 'payload';
import { buildConfig } from 'payload';

type EntityAccess = Record<string, Access>;

const denyAll: Access = () => false;

/**
 * Fills every operation a collection or global leaves undeclared. Payload would fill it with
 * `Boolean(user)`, and a user here is every camp participant who has logged in through Cevi.DB.
 *
 * See https://payloadcms.com/docs/access-control/overview
 */
export const applyDefaultAccess = (config: {
  collections?: Pick<CollectionConfig, 'access'>[];
  globals?: Pick<GlobalConfig, 'access'>[];
}): void => {
  for (const global of config.globals ?? []) {
    global.access = {
      read: hasAdminOrWebAccess,
      update: hasAdminOrWebAccess,
      readVersions: hasAdminOrWebAccess,
      ...global.access,
    };
  }

  for (const collection of config.collections ?? []) {
    collection.access = {
      read: hasEditorialAccess,
      create: hasAdminOrWebAccess,
      update: hasEditorialAccess,
      delete: hasAdminOrWebAccess,
      readVersions: hasAdminOrWebAccess,
      unlock: isFullAdmin,
      ...collection.access,
    };
  }
};

interface ReadOperation {
  args?: unknown;
  operation: string;
  overrideAccess?: boolean | undefined;
  req: PayloadRequest;
}

/**
 * Turns a read with `draft: true` into a read of the published state, unless the reader may see
 * the versions or edit the document. Payload swaps in the newest draft after checking `read`
 * alone, never `readVersions`, so `?draft=true` on anything everybody may read, like the header
 * or the emergency cards, handed out every unpublished edit.
 *
 * `update` counts as well because the program team edits the pages it was named on without
 * holding `readVersions`. A `Where` counts as permission, the `read` rule already narrows the
 * documents the draft can come from.
 */
const withoutForeignDrafts = async (
  access: Partial<Record<'readVersions' | 'update', Access>>,
  { args, operation, overrideAccess, req }: ReadOperation,
): Promise<unknown> => {
  if (operation !== 'read' || overrideAccess === true) return args;
  if (typeof args !== 'object' || args === null || !('draft' in args) || args.draft !== true) {
    return args;
  }

  for (const rule of [access.readVersions, access.update]) {
    if (rule !== undefined && (await rule({ req })) !== false) return args;
  }
  return { ...args, draft: false };
};

const withoutForeignDraftsOfCollection: CollectionBeforeOperationHook = async (operation) =>
  (await withoutForeignDrafts(operation.collection.access, operation)) as typeof operation.args;

const withoutForeignDraftsOfGlobal: GlobalBeforeOperationHook = async (operation) =>
  await withoutForeignDrafts(operation.global.access, operation);

const hasDrafts = (entity: { versions?: unknown }): boolean =>
  typeof entity.versions === 'object' &&
  entity.versions !== null &&
  Boolean((entity.versions as { drafts?: unknown }).drafts);

/**
 * Keeps the drafts of every draft-enabled collection and global to those who may see its
 * versions or edit it, see `withoutForeignDrafts`.
 */
export const keepDraftsToEditors = (config: {
  collections?: Pick<CollectionConfig, 'hooks' | 'versions'>[];
  globals?: Pick<GlobalConfig, 'hooks' | 'versions'>[];
}): void => {
  for (const global of (config.globals ?? []).filter((entity) => hasDrafts(entity))) {
    global.hooks = {
      ...global.hooks,
      beforeOperation: [...(global.hooks?.beforeOperation ?? []), withoutForeignDraftsOfGlobal],
    };
  }
  for (const collection of (config.collections ?? []).filter((entity) => hasDrafts(entity))) {
    collection.hooks = {
      ...collection.hooks,
      beforeOperation: [
        ...(collection.hooks?.beforeOperation ?? []),
        withoutForeignDraftsOfCollection,
      ],
    };
  }
};

type AccessAnswer = Awaited<ReturnType<Access>>;

const narrowedToDocuments = async (
  answer: AccessAnswer | Promise<AccessAnswer>,
): Promise<AccessAnswer> => ((await answer) === true ? {} : answer);

/**
 * Serves a file only through the collection its document is in. Several upload collections share
 * one bucket, and Payload looks the document up only when `read` answers with a `Where`: on a
 * plain `true` the storage handler gets the bare filename. An empty `Where` allows the same
 * documents and has Payload find the one the file, or one of its sizes, belongs to.
 */
export const requireCollectionFileMatch = (config: {
  collections?: Pick<CollectionConfig, 'access' | 'upload'>[];
}): void => {
  for (const collection of config.collections ?? []) {
    const read = collection.access?.read;
    if (!Boolean(collection.upload) || read === undefined) continue;
    collection.access = {
      ...collection.access,
      read: (args): ReturnType<Access> =>
        args.isReadingStaticFile === true ? narrowedToDocuments(read(args)) : read(args),
    };
  }
};

/**
 * Runs after every other plugin, so it also reaches the collections a plugin adds: the forms,
 * the redirects, the search index, the imports and exports, the MCP API keys. Applied to the
 * plain config only, an operation a plugin left out, like `readVersions` on the forms, stayed
 * open to every participant.
 */
const defaultAccessPlugin: Plugin = (config) => {
  applyDefaultAccess(config);
  // before the file match, which narrows whatever `read` answers
  applyAccessGrants(config);
  keepDraftsToEditors(config);
  requireCollectionFileMatch(config);
  return config;
};

/**
 * What Payload adds on its own while it sanitizes the config, after the last plugin has run and
 * with `Boolean(user)` on every operation. No option reaches these, so they are narrowed on the
 * sanitized config. Payload's own code writes them through the database adapter or with
 * `overrideAccess`, which these rules do not touch.
 */
const INTERNAL_COLLECTION_ACCESS: Record<string, EntityAccess> = {
  // a lock is written by whoever edits a document, which is anyone working in the admin panel
  'payload-locked-documents': {
    read: canOpenAdminPanel,
    create: canOpenAdminPanel,
    update: canOpenAdminPanel,
    delete: canOpenAdminPanel,
  },
  // the folders of the documents and images: seen by the editors, arranged by who edits these files
  'payload-folders': {
    read: isEditor,
    create: hasAdminOrWebAccess,
    update: hasAdminOrWebAccess,
    delete: hasAdminOrWebAccess,
    readVersions: hasAdminOrWebAccess,
  },
  'payload-migrations': { read: denyAll, create: denyAll, update: denyAll, delete: denyAll },
};

const INTERNAL_GLOBAL_ACCESS: Record<string, EntityAccess> = {
  // when each scheduled task last ran; rewriting it stalls a task or runs it on every poll
  'payload-jobs-stats': { read: denyAll, update: denyAll },
};

/** Narrows the collections and globals Payload added by itself, see `INTERNAL_COLLECTION_ACCESS`. */
export const restrictInternalEntities = (config: {
  collections: { slug: string; access: object }[];
  globals: { slug: string; access: object }[];
}): void => {
  for (const collection of config.collections) {
    const access = INTERNAL_COLLECTION_ACCESS[collection.slug];
    if (access !== undefined) Object.assign(collection.access, access);
  }
  for (const global of config.globals) {
    const access = INTERNAL_GLOBAL_ACCESS[global.slug];
    if (access !== undefined) Object.assign(global.access, access);
  }
};

/**
 * Builds a secure config by applying default access rules to all globals and collections.
 * This overrides the default access rules in Payload. This is necessary
 * as we have the unique situation that all users with a CeviDB login can sign in
 * to the page, but they should not be able to access the admin panel or the API.
 *
 * It also registers `stripControlCharactersPlugin`, which strips unrenderable control
 * characters from everything that is saved, and `auditLogPlugin`, which records who saved it.
 *
 * This function will also apply the default buildConfig function to the config.
 *
 * @param config the payload configuration to secure
 */
export const buildSecureConfig = async (config: Config): Promise<SanitizedConfig> => {
  // these plugins have to see the collections the other plugins add, so they are registered here
  // instead of walking `config.collections` directly
  config.plugins = [
    ...(config.plugins ?? []),
    defaultAccessPlugin,
    auditLogPlugin,
    stripControlCharactersPlugin,
  ];

  const sanitizedConfig = await buildConfig(config);
  restrictInternalEntities(sanitizedConfig);
  return sanitizedConfig;
};
