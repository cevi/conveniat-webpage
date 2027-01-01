import { canOpenAdminPanel } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type {
  AuditAction,
  AuditDetails,
  NewAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  areaOf,
  BILLING_COLLECTIONS,
  PUBLIC_TITLE_COLLECTIONS,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { isFirstRead } from '@/features/payload-cms/payload-cms/audit-log/first-read';
import {
  auditActorOf,
  recordAuditEvent,
  recordAuditEventIfPossible,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import {
  FEATURE_FLAGS_ENTITY,
  switchedFlags,
} from '@/features/payload-cms/payload-cms/audit-log/record-feature-flags';
import {
  LOG_PATIENCE_MS,
  waitAtMost,
} from '@/features/payload-cms/payload-cms/audit-log/wait-at-most';
import { mcpOriginOf } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import { createHash } from 'node:crypto';
import type {
  CollectionAfterChangeHook,
  CollectionAfterOperationHook,
  CollectionConfig,
  GlobalAfterChangeHook,
  GlobalConfig,
  PayloadRequest,
  Plugin,
  Where,
} from 'payload';

/*
The audit log for every collection and global: who saved or deleted something, and who opened
billing data. Our own code reads and writes with `overrideAccess`, which the hooks see, so only
what a person did themselves is recorded. `payloadAPI` cannot tell the two apart, the pages of the
admin panel use the local API as well.
*/

/** Most documents of a list an entry names. */
const MAX_LISTED_IDS = 100;

/** Written with every save, so they say nothing about what somebody changed. */
const BOOKKEEPING_FIELDS = new Set(['id', 'createdAt', 'updatedAt', 'globalType']);

interface PersonalRequest {
  overrideAccess?: boolean | undefined;
  req: PayloadRequest;
}

/** Whether somebody working in the admin panel did this, rather than our code or a participant. */
const isByPerson = ({ overrideAccess, req }: PersonalRequest): boolean =>
  overrideAccess !== true && req.context['internal'] !== true && canOpenAdminPanel({ req });

/**
 * Whether a save is one of the drafts the admin panel stores on its own while somebody types. The
 * address says so, and anybody can write that into an address, so the save has to be one as well:
 * over REST, to a single document whose drafts are stored that way, and still a draft.
 */
const isDraftAutosave = (
  { payloadAPI, query, routeParams }: PayloadRequest,
  { versions }: Pick<CollectionConfig | GlobalConfig, 'versions'>,
  data: Record<string, unknown>,
): boolean =>
  payloadAPI === 'REST' &&
  String(query['autosave']) === 'true' &&
  // without it, a save with the status `draft` takes a published document offline
  String(query['draft']) === 'true' &&
  (routeParams?.['id'] !== undefined || routeParams?.['global'] !== undefined) &&
  typeof versions === 'object' &&
  typeof versions.drafts === 'object' &&
  Boolean(versions.drafts.autosave) &&
  data['_status'] === 'draft';

/**
 * A value in a form two versions of a document can be compared in. A form sends an untouched field
 * as empty where the stored document has none, and the keys of an object in another order.
 */
const normalised = (value: unknown): unknown => {
  if (value === null || value === '' || value === false) return undefined;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.length === 0 ? undefined : value.map((entry) => normalised(entry));
  }
  if (typeof value !== 'object') return value;
  const entries = Object.entries(value)
    .map(([key, entry]) => [key, normalised(entry)] as const)
    .filter(([, entry]) => entry !== undefined);
  if (entries.length === 0) return undefined;
  return Object.fromEntries(entries.toSorted(([one], [other]) => one.localeCompare(other)));
};

const isSame = (one: unknown, other: unknown): boolean =>
  JSON.stringify(normalised(one)) === JSON.stringify(normalised(other));

/** The names of the top-level fields a save changed. */
export const changedFields = (
  data: Record<string, unknown>,
  previous: Record<string, unknown>,
): string[] =>
  Object.keys(data)
    .filter((name) => !BOOKKEEPING_FIELDS.has(name))
    // the publishing keeps notes of its own in fields like `_locale`
    .filter((name) => name === '_status' || !name.startsWith('_'))
    .filter((name) => !isSame(data[name], previous[name]))
    .toSorted();

const isInTrash = ({ deletedAt }: Record<string, unknown>): boolean =>
  deletedAt !== undefined && deletedAt !== null;

/**
 * What a save did. The trash is a save of `deletedAt`, too. The edits of a page are stored as automatic drafts before it is published, so
 * publishing often changes nothing but the status and is worth a name of its own.
 */
const describeUpdate = (
  data: Record<string, unknown>,
  previous: Record<string, unknown>,
): { action: AuditAction; fields: string[] } => {
  const fields = changedFields(data, previous);
  if (fields.includes('deletedAt')) {
    return {
      action: isInTrash(data) ? 'trashed' : 'untrashed',
      fields: fields.filter((name) => name !== 'deletedAt'),
    };
  }
  return fields.includes('_status') && data['_status'] === 'published'
    ? { action: 'published', fields: fields.filter((name) => name !== '_status') }
    : { action: 'updated', fields };
};

/** The fields a list was filtered by. Their values may be a name somebody searched for. */
export const filteredFields = (where: unknown): string[] => {
  if (typeof where !== 'object' || where === null) return [];
  const names = Object.entries(where as Where).flatMap(([name, condition]) =>
    ['and', 'or'].includes(name.toLowerCase()) && Array.isArray(condition)
      ? condition.flatMap((part) => filteredFields(part))
      : [name],
  );
  return [...new Set(names)].toSorted();
};

const idOf = (document: unknown): string | undefined => {
  if (typeof document !== 'object' || document === null || !('id' in document)) return undefined;
  const { id } = document;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : undefined;
};

/**
 * What a document is called, for content that is made to be published. The title of anything else
 * may be a person's name, so those are known by their id alone.
 */
const titleOf = (
  config: Pick<CollectionConfig, 'admin' | 'slug' | 'versions'>,
  document: unknown,
): string | undefined => {
  const { slug, versions } = config;
  const isContent =
    PUBLIC_TITLE_COLLECTIONS.has(slug) ||
    (typeof versions === 'object' && Boolean(versions.drafts));
  const field = config.admin?.useAsTitle;
  if (!isContent || field === undefined) return undefined;
  const title = (document as Record<string, unknown> | null)?.[field];
  return typeof title === 'string' && title !== '' ? title : undefined;
};

const targetOf = (
  config: Pick<CollectionConfig, 'admin' | 'slug' | 'versions'>,
  document: unknown,
): Pick<NewAuditEvent, 'targetId' | 'targetName'> => {
  const targetId = idOf(document);
  const targetName = titleOf(config, document);
  return {
    ...(targetId === undefined ? {} : { targetId }),
    ...(targetName === undefined ? {} : { targetName }),
  };
};

/** The details of a change, with the MCP key and the request that made it. */
const withKey = (request: PayloadRequest, details: AuditDetails): AuditDetails => ({
  ...details,
  ...mcpOriginOf(request),
});

const recordCollectionSave: CollectionAfterChangeHook = async ({
  collection,
  data,
  doc,
  operation,
  overrideAccess,
  previousDoc,
  req,
}) => {
  if (!isByPerson({ overrideAccess, req })) return;
  const entity = `collections/${collection.slug}`;
  if (req.context['isRestoringVersion'] === true) {
    // the older version is compared with every language of the document, which names fields that
    // did not change
    await recordAuditEventIfPossible({
      ...auditActorOf(req),
      area: areaOf(entity),
      action: 'version-restored',
      entity,
      ...targetOf(collection, doc),
      details: withKey(req, {}),
    });
    return;
  }
  const { action, fields } = describeUpdate(data, previousDoc as Record<string, unknown>);
  const isPlainUpdate = operation === 'update' && action === 'updated';
  if (isPlainUpdate && (fields.length === 0 || isDraftAutosave(req, collection, data))) return;
  await recordAuditEventIfPossible({
    ...auditActorOf(req),
    area: areaOf(entity),
    action: operation === 'create' ? 'created' : action,
    entity,
    ...targetOf(collection, doc),
    // everything is new in a new document
    details: withKey(req, operation === 'create' ? {} : { fields }),
  });
};

const recordGlobalSave: GlobalAfterChangeHook = async ({
  data,
  doc,
  global,
  overrideAccess,
  previousDoc,
  req,
}) => {
  if (!isByPerson({ overrideAccess, req })) return;
  const entity = `globals/${global.slug}`;
  if (entity === FEATURE_FLAGS_ENTITY) {
    // an entry each, which says whether the flag went on or off
    const switched = switchedFlags(
      doc as Record<string, unknown>,
      previousDoc as Record<string, unknown>,
    );
    const entries = switched.map(({ name, action }) =>
      recordAuditEventIfPossible({
        ...auditActorOf(req),
        area: areaOf(entity),
        action,
        entity,
        targetId: name,
        details: withKey(req, {}),
      }),
    );
    await waitAtMost(Promise.all(entries), LOG_PATIENCE_MS, []);
    return;
  }
  const saved = data as Record<string, unknown>;
  const { action, fields } = describeUpdate(saved, previousDoc as Record<string, unknown>);
  if (action === 'updated' && (fields.length === 0 || isDraftAutosave(req, global, saved))) return;
  await recordAuditEventIfPossible({
    ...auditActorOf(req),
    area: areaOf(entity),
    action,
    entity,
    details: withKey(req, { fields }),
  });
};

const documentsOf = (result: unknown): unknown[] =>
  typeof result === 'object' && result !== null && 'docs' in result && Array.isArray(result.docs)
    ? result.docs
    : [];

const recordDeletion: CollectionAfterOperationHook = async ({
  collection,
  operation,
  overrideAccess,
  req,
  result,
}) => {
  const isDeletion = operation === 'delete' || operation === 'deleteByID';
  if (!isDeletion || !isByPerson({ overrideAccess, req })) return result;
  const entity = `collections/${collection.slug}`;
  const deleted = operation === 'delete' ? documentsOf(result) : [result];
  if (deleted.length === 0) return result;
  await recordAuditEventIfPossible({
    ...auditActorOf(req),
    area: areaOf(entity),
    action: 'deleted',
    entity,
    ...(deleted.length === 1 ? targetOf(collection, deleted[0]) : {}),
    details: withKey(
      req,
      deleted.length === 1
        ? {}
        : { count: deleted.length, ids: deleted.flatMap((entry) => idOf(entry) ?? []) },
    ),
  });
  return result;
};

const recordRead: CollectionAfterOperationHook = async ({
  args,
  collection,
  operation,
  overrideAccess,
  req,
  result,
}) => {
  if (operation !== 'find' && operation !== 'findByID') return result;
  if (!isByPerson({ overrideAccess, req })) return result;
  // the page behind a link the browser loads ahead is not one somebody opened
  if (req.headers.get('next-router-prefetch') !== null) return result;
  // the documents another one points to are read along with it
  if ('currentDepth' in args && (args.currentDepth ?? 0) > 0) return result;

  const entity = `collections/${collection.slug}`;
  const actor = auditActorOf(req);
  const shared = { ...actor, area: areaOf(entity), entity };
  if (operation === 'findByID') {
    const target = targetOf(collection, result);
    if (target.targetId === undefined) return result;
    if (await isFirstRead(actor.actorId, `${entity}:${target.targetId}`)) {
      await recordAuditEventIfPossible({ ...shared, action: 'opened', ...target });
    }
    return result;
  }

  const ids = documentsOf(result).flatMap((entry) => idOf(entry) ?? []);
  if (ids.length === 0) return result;
  // the hash keeps a searched name out of Redis
  const shown = createHash('sha256').update(ids.join(',')).digest('hex');
  if (await isFirstRead(actor.actorId, `${entity}:list:${shown}`)) {
    await recordAuditEventIfPossible({
      ...shared,
      action: 'listed',
      details: {
        count: ids.length,
        ids: ids.slice(0, MAX_LISTED_IDS),
        fields: 'where' in args ? filteredFields(args.where) : [],
      },
    });
  }
  return result;
};

type UploadHandler = NonNullable<
  Exclude<NonNullable<CollectionConfig['upload']>, boolean>['handlers']
>[number];

/** Runs before the handler that sends the file, which is not reached when the entry fails. */
const recordFile = (entity: string): UploadHandler =>
  (async (request, { doc }): Promise<Response | undefined> => {
    if (!request.user) return undefined;
    const targetId = idOf(doc);
    try {
      await recordAuditEvent({
        ...auditActorOf(request),
        area: areaOf(entity),
        action: 'opened',
        entity,
        ...(targetId === undefined ? {} : { targetId }),
      });
      return undefined;
    } catch {
      return Response.json({ error: 'The audit log is not available.' }, { status: 503 });
    }
  }) as UploadHandler;

const append = <T>(hooks: T[] | undefined, ...added: T[]): T[] => [...(hooks ?? []), ...added];

/** Attaches the audit log to every collection and global of the config. */
export const auditLogPlugin: Plugin = (config) => {
  for (const global of config.globals ?? []) {
    global.hooks = {
      ...global.hooks,
      afterChange: append(global.hooks?.afterChange, recordGlobalSave),
    };
  }
  for (const collection of config.collections ?? []) {
    const isBilling = BILLING_COLLECTIONS.includes(collection.slug);
    collection.hooks = {
      ...collection.hooks,
      afterChange: append(collection.hooks?.afterChange, recordCollectionSave),
      afterOperation: append(
        collection.hooks?.afterOperation,
        recordDeletion,
        ...(isBilling ? [recordRead] : []),
      ),
    };
    if (isBilling && typeof collection.upload === 'object') {
      collection.upload = {
        ...collection.upload,
        handlers: [
          recordFile(`collections/${collection.slug}`),
          ...(collection.upload.handlers ?? []),
        ],
      };
    }
  }
  return config;
};
