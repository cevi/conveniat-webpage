/** What an entry is about, the first filter of the page. */
export const AUDIT_AREAS = ['access', 'billing', 'content', 'log'] as const;
export type AuditArea = (typeof AUDIT_AREAS)[number];

export const AUDIT_ACTIONS = [
  'right-given',
  'right-removed',
  'groups-changed',
  'users-merged',
  'opened',
  'listed',
  'exported',
  'billing-action',
  'created',
  'updated',
  'published',
  'deleted',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** How the person came in; `login` is Cevi.DB changing somebody's groups at their login. */
export type AuditChannel = 'admin' | 'mcp' | 'login';

/** What an entry says beyond who, what and when. Never the values of personal data. */
export interface AuditDetails {
  /** a right: the entry or role it is on, see `access-grants.ts`, and its level */
  right?: string;
  from?: string;
  to?: string;
  /** a save: the names of the changed fields; a list: the fields it was filtered by */
  fields?: string[];
  /** how many documents a list or an export held */
  count?: number;
  /** the documents of a list or of a bulk deletion */
  ids?: string[];
  /** an export or a billing action: the last part of its address, such as `export-csv` */
  operation?: string;
  /** the Cevi.DB groups a login added and took away */
  groupsAdded?: number[];
  groupsRemoved?: number[];
  /** the user that was merged into another one and is gone */
  mergedUser?: string;
}

export interface AuditActor {
  actorId: string | null;
  actorName: string;
  actorRoles: string[];
  channel: AuditChannel;
}

export interface NewAuditEvent extends AuditActor {
  area: AuditArea;
  action: AuditAction;
  /** `collections/<slug>` or `globals/<slug>` */
  entity: string;
  targetId?: string;
  targetName?: string;
  details?: AuditDetails;
}

/** The entity the audit log's own entries are about. */
export const AUDIT_LOG_ENTITY = 'audit-log';

/** Entries are deleted after this time; the trigger on the table refuses anything earlier. */
export const AUDIT_RETENTION_YEARS = 2;

/** What holds the bills and the people they are for; opening one of these is recorded. */
export const BILLING_COLLECTIONS: readonly string[] = [
  'bill-participants',
  'bill-payments',
  'bill-pdfs',
  'bank-imports',
  'visit-day-bills',
  'visit-day-bill-events',
];

const BILLING_ENTITIES = new Set([
  ...BILLING_COLLECTIONS.map((slug) => `collections/${slug}`),
  'globals/bill-settings',
  'globals/visit-day-bill-settings',
]);

/** Where a save changes what somebody may do. */
const ACCESS_ENTITIES = new Set([
  'collections/payload-mcp-api-keys',
  'collections/permissions',
  'collections/piket-schedules',
  'collections/users',
  'collections/wristband-helpers',
  'globals/registration-management',
]);

/** The area a save or a read of an entity belongs to. */
export const areaOf = (entity: string): AuditArea => {
  if (BILLING_ENTITIES.has(entity)) return 'billing';
  return ACCESS_ENTITIES.has(entity) ? 'access' : 'content';
};
