/** What an entry is about, the first filter of the page. */
export const AUDIT_AREAS = ['access', 'billing', 'content', 'chat', 'mcp', 'log', 'login'] as const;
export type AuditArea = (typeof AUDIT_AREAS)[number];

export const AUDIT_ACTIONS = [
  'right-given',
  'right-removed',
  'groups-changed',
  'users-merged',
  'user-blocked',
  'user-unblocked',
  'opened',
  'listed',
  'exported',
  'billing-action',
  'created',
  'updated',
  'published',
  'deleted',
  'trashed',
  'untrashed',
  'version-restored',
  'private-chat-opened',
  'switched-on',
  'switched-off',
  'guest-link-created',
  'guest-link-revoked',
  'mcp-request',
  'mcp-refused',
  'login',
  'login-failed',
  'logout',
  'session-ended',
  'login-reported',
  'session-revoked',
  'admin-mode-started',
  'admin-mode-ended',
  'admin-mode-country-changed',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * How the person came in; `login` is a login itself, or Cevi.DB changing somebody's groups at
 * their login.
 */
export type AuditChannel = 'admin' | 'mcp' | 'login';

/** `done` for what happened, `failed` for what was announced and then failed. */
export type AuditOutcome = 'done' | 'failed';

/**
 * Why admin mode ended: its own button, the logout of the app session, its time or an hour
 * without use, a report of its login, a full admin in the list of admin sessions, or Cevi.DB no
 * longer giving any role of the admin panel.
 */
export const ADMIN_SESSION_END_REASONS = [
  'ended',
  'logout',
  'expired',
  'idle',
  'reported',
  'revoked',
  'role-lost',
] as const;
export type AdminSessionEndReason = (typeof ADMIN_SESSION_END_REASONS)[number];

/** Why somebody opens a private chat they are not a member of. */
export const PRIVATE_CHAT_REASONS = ['report', 'safety', 'technical', 'other'] as const;
export type PrivateChatReason = (typeof PRIVATE_CHAT_REASONS)[number];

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
  /**
   * an export or a billing action: the last part of its address, such as `export-csv`; an MCP
   * request: its tool, or its method where it calls none
   */
  operation?: string;
  /** the Cevi.DB groups a login added and took away */
  groupsAdded?: number[];
  groupsRemoved?: number[];
  /** the user that was merged into another one and is gone */
  mergedUser?: string;
  /** a private chat: why it was opened, and the explanation the person typed */
  reason?: PrivateChatReason;
  note?: string;
  /** the MCP key somebody's client used */
  mcpKey?: string;
  /** the id a request over MCP shares with the changes it made and with the entry of its failure */
  mcpRequest?: string;
  /** how many MCP requests had no key or a wrong one, since the last entry about them */
  refused?: { missing: number; wrong: number };
  /** a login, a logout or the end of a session: where it came from, see `login-origin.ts` */
  login?: LoginDetails;
  /** any other request: where it came from, see `RequestOrigin` */
  origin?: OriginDetails;
}

/**
 * Where a request other than a login came from: the network of its IP address and the user agent.
 * The full address is kept apart, like that of a login.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- Prisma takes it as JSON only with the index signature a type has
export type OriginDetails = {
  /** see `networkOf`; the full address is in `AuditAddress` for `AUDIT_ADDRESS_DAYS` */
  network?: string;
  /** the `User-Agent` header as the browser sent it, cut to `USER_AGENT_LENGTH` */
  userAgent?: string;
};

/**
 * Where a login came from: the network of the IP address, its country and city, the browser's user
 * agent and the families read from it. The one place the log keeps something about a person beyond
 * ids, because after a stolen login it has to say from where. The full address is kept apart, for
 * 90 days only.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- Prisma takes it as JSON only with the index signature a type has
export type LoginDetails = {
  browser?: string;
  os?: string;
  country?: string;
  city?: string;
  /**
   * the network of the IP address, see `networkOf`; the full address is in `AuditAddress` for
   * `AUDIT_ADDRESS_DAYS`
   */
  network?: string;
  /** the `User-Agent` header as the browser sent it, cut to `USER_AGENT_LENGTH` */
  userAgent?: string;
  /** a failed login: what Auth.js called the error, and Cevi.DB's OAuth error code */
  failure?: string;
  oauthError?: string;
  /**
   * a session that ended or was ended: `refused` by Cevi.DB, `revoked` after a report, or
   * `reused` when Cevi.DB refused a refresh token that was used up elsewhere
   */
  reason?: 'refused' | 'revoked' | 'reused';
  /** a login of somebody watched for logins: whether it came from a device or place not seen */
  isNew?: boolean;
  /** the end of admin mode: why, see `ADMIN_SESSION_END_REASONS` */
  adminModeEnd?: AdminSessionEndReason;
};

export interface AuditActor {
  actorId: string | null;
  actorName: string;
  actorRoles: string[];
  channel: AuditChannel;
}

/**
 * Where a request came from, as it arrives: the full IP address, see `clientAddressOf`, and the user
 * agent. The entry keeps the network in `details.origin`, the full address goes to `AuditAddress`.
 */
export interface RequestOrigin {
  ip?: string;
  userAgent?: string;
}

export interface NewAuditEvent extends AuditActor {
  area: AuditArea;
  action: AuditAction;
  /** `collections/<slug>`, `globals/<slug>`, `CHAT_ENTITY`, `MCP_ENTITY` or `AUDIT_LOG_ENTITY` */
  entity: string;
  targetId?: string;
  targetName?: string;
  details?: AuditDetails;
  origin?: RequestOrigin;
}

/** The entity of an opened chat; the chats are in Postgres and no collection of Payload. */
export const CHAT_ENTITY = 'chats';

/** The entity of an MCP request that is about no collection, such as listing the tools. */
export const MCP_ENTITY = 'mcp';

/** The entity of a login and of everything else about a session; the target is its `session_id`. */
export const SESSION_ENTITY = 'sessions';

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

/**
 * Content whose title everybody in the app reads, so an entry may name it, like the pages and
 * everything else with drafts.
 */
export const PUBLIC_TITLE_COLLECTIONS: ReadonlySet<string> = new Set(['camp-map-annotations']);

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
