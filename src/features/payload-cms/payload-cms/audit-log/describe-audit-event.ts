import { toRoleTarget } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { ROLE_LABELS } from '@/features/payload-cms/payload-cms/access-rules/role-labels';
import { isRole, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type {
  AuditDetails,
  LoginDetails,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  ADMIN_SESSIONS_ENTITY,
  AUDIT_ACTIONS,
  AUDIT_AREAS,
  AUDIT_LOG_ENTITY,
  BLOCKED_PEOPLE_ENTITY,
  CHAT_ENTITY,
  MCP_ENTITY,
  PRIVATE_CHAT_REASONS,
  SESSION_ENTITY,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  actionLabels,
  adminModeEndLabels,
  areaLabels,
  channelLabels,
  operationLabels,
  privateChatReasonLabels,
  auditLogTexts as texts,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import { FEATURE_FLAGS_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/record-feature-flags';
import { adminSessionsTitle } from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import type { ProtocolEntry } from '@/features/payload-cms/payload-cms/components/protocol/protocol-table';
import { formatProtocolTime } from '@/features/payload-cms/payload-cms/components/protocol/protocol-texts';
import { blockedPeopleTitle } from '@/features/payload-cms/payload-cms/components/user-block/user-block-texts';
import { findFeatureFlagSwitch } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-switches';
import { ACCESS_LEVELS } from '@/features/payload-cms/payload-cms/utils/access-levels';
import type { AdminEntity } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import {
  ACCESS_OVERVIEW_GROUP_PARAMETER,
  ACCESS_OVERVIEW_TAB_PARAMETER,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { levelLabels } from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { AuditEvent } from '@/lib/prisma/client';
import type { Locale } from '@/types/types';

/** An entry in words, for the page and the export alike. */
export interface DescribedAuditEvent {
  id: string;
  time: string;
  person: string;
  roles: string;
  channel: string;
  area: string;
  action: string;
  hasFailed: boolean;
  /** what exactly, in one line: the right and its levels, the export, the number of entries */
  summary: string;
  /** the rest, a line each */
  details: string[];
  entity: string;
  target: string;
  /** the document in the admin panel, where there can be one */
  href?: string;
}

export interface DescriptionContext {
  entities: readonly Pick<AdminEntity, 'type' | 'slug' | 'label'>[];
  /** see `findTargetUserNames` */
  userNames: ReadonlyMap<string, string>;
  /** the full IP addresses of login entries that still have one, see `findAuditAddresses` */
  auditAddresses: ReadonlyMap<string, string>;
  adminRoute: string;
  locale: Locale;
}

const levelName = (level: string | undefined, locale: Locale): string | undefined => {
  const known = ACCESS_LEVELS.find((candidate) => candidate === level);
  return known === undefined ? level : levelLabels[known][locale];
};

const reasonName = (reason: string, locale: Locale): string => {
  const known = PRIVATE_CHAT_REASONS.find((candidate) => candidate === reason);
  return known === undefined ? reason : privateChatReasonLabels[known][locale];
};

const entityLabel = (entity: string, { entities, locale }: DescriptionContext): string => {
  if (entity === AUDIT_LOG_ENTITY) return texts.title[locale];
  if (entity === CHAT_ENTITY) return texts.chat[locale];
  if (entity === MCP_ENTITY) return texts.mcpServer[locale];
  if (entity === SESSION_ENTITY) return texts.session[locale];
  if (entity === ADMIN_SESSIONS_ENTITY) return adminSessionsTitle[locale];
  if (entity === BLOCKED_PEOPLE_ENTITY) return blockedPeopleTitle[locale];
  return (
    entities.find((candidate) => `${candidate.type}/${candidate.slug}` === entity)?.label ?? entity
  );
};

const describeRight = (
  action: string,
  { right = '', from, to }: AuditDetails,
  context: DescriptionContext,
): string => {
  const { locale } = context;
  const role = Object.values(Roles).find((candidate) => toRoleTarget(candidate) === right);
  if (role !== undefined) return `${texts.role[locale]} «${ROLE_LABELS[role][locale]}»`;
  const label = entityLabel(right, context);
  if (action === 'right-removed') return `${label}: ${levelName(from, locale) ?? ''}`;
  const given = levelName(to, locale) ?? '';
  return from === undefined
    ? `${label}: ${given}`
    : `${label}: ${levelName(from, locale)} → ${given}`;
};

/** A login in one line: the device, then the place, like `Firefox / Windows · Zürich, Schweiz`. */
const describeLogin = ({ browser, os, city, country }: LoginDetails, locale: Locale): string => {
  const device = [browser, os]
    .flatMap((family) => {
      if (family === undefined) return [];
      return family === 'other' ? [texts.unknownFamily[locale]] : [family];
    })
    .join(' / ');
  const countryName =
    country === undefined
      ? undefined
      : (new Intl.DisplayNames([locale], { type: 'region' }).of(country) ?? country);
  const place = [city, countryName].filter((part) => part !== undefined).join(', ');
  return [device, place === '' ? texts.unknownPlace[locale] : place]
    .filter((part) => part !== '')
    .join(' · ');
};

const summarise = (action: string, details: AuditDetails, context: DescriptionContext): string => {
  const { locale } = context;
  if (details.login?.browser !== undefined) {
    return describeLogin(details.login, locale);
  }
  if (details.right !== undefined) return describeRight(action, details, context);
  if (action === 'admin-mode-country-changed') {
    return `${details.from ?? texts.unknownPlace[locale]} → ${details.to ?? texts.unknownPlace[locale]}`;
  }
  if (details.operation !== undefined) {
    return operationLabels[details.operation]?.[locale] ?? details.operation;
  }
  if (details.refused !== undefined) {
    return `${details.refused.missing + details.refused.wrong} ${texts.requests[locale]}`;
  }
  if (details.count === undefined) return '';
  return `${details.count} ${(details.count === 1 ? texts.entry : texts.entries)[locale]}`;
};

const endedLabels = {
  refused: texts.endedByCeviDb,
  revoked: texts.endedByReport,
  reused: texts.endedByReuse,
};

const listDetails = (
  { action, traceId }: Pick<AuditEvent, 'action' | 'traceId'>,
  details: AuditDetails,
  locale: Locale,
  ip: string | undefined,
): string[] => {
  const { login = {}, origin = {} } = details;
  const network = login.network ?? origin.network;
  const userAgent = login.userAgent ?? origin.userAgent;
  const flags = [
    ...(login.isNew === true ? [texts.newDevice[locale]] : []),
    ...(login.reason === undefined ? [] : [endedLabels[login.reason][locale]]),
    ...(login.adminModeEnd === undefined ? [] : [adminModeEndLabels[login.adminModeEnd][locale]]),
  ];
  const lines: [string, readonly (string | number)[] | undefined][] = [
    [(action === 'listed' ? texts.filteredBy : texts.fields)[locale], details.fields],
    [texts.groupsAdded[locale], details.groupsAdded],
    [texts.groupsRemoved[locale], details.groupsRemoved],
    [texts.mergedUser[locale], details.mergedUser === undefined ? undefined : [details.mergedUser]],
    [texts.ids[locale], details.ids],
    [
      texts.reason[locale],
      details.reason === undefined ? undefined : [reasonName(details.reason, locale)],
    ],
    [texts.note[locale], details.note === undefined ? undefined : [details.note]],
    [texts.mcpKey[locale], details.mcpKey === undefined ? undefined : [details.mcpKey]],
    [texts.wrongKey[locale], details.refused === undefined ? undefined : [details.refused.wrong]],
    [
      texts.missingKey[locale],
      details.refused === undefined ? undefined : [details.refused.missing],
    ],
    [texts.mcpRequest[locale], details.mcpRequest === undefined ? undefined : [details.mcpRequest]],
    [texts.total[locale], details.total === undefined ? undefined : [details.total]],
    [
      texts.filter[locale],
      details.filter === undefined ? undefined : [JSON.stringify(details.filter)],
    ],
    [texts.page[locale], details.page === undefined ? undefined : [details.page]],
    [texts.limit[locale], details.limit === undefined ? undefined : [details.limit]],
    [texts.sort[locale], details.sort === undefined ? undefined : [details.sort]],
    [texts.error[locale], details.error === undefined ? undefined : [details.error]],
    [texts.attempts[locale], details.attempts === undefined ? undefined : [details.attempts]],
    [texts.failure[locale], login.failure === undefined ? undefined : [login.failure]],
    [texts.cevidbError[locale], login.oauthError === undefined ? undefined : [login.oauthError]],
    ip === undefined
      ? [texts.network[locale], network === undefined ? undefined : [network]]
      : [texts.address[locale], [ip]],
    [texts.userAgent[locale], userAgent === undefined ? undefined : [userAgent]],
    [texts.traceId[locale], traceId === null ? undefined : [traceId]],
  ];
  return [
    ...flags,
    ...lines.flatMap(([label, values]) =>
      values === undefined || values.length === 0 ? [] : [`${label}: ${values.join(', ')}`],
    ),
  ];
};

const hrefOf = (
  { action, entity, targetId }: Pick<AuditEvent, 'action' | 'entity' | 'targetId'>,
  { adminRoute, entities }: DescriptionContext,
): string | undefined => {
  if (entity === 'collections/access-grants') {
    return `${adminRoute}/access-overview?${ACCESS_OVERVIEW_TAB_PARAMETER}=groups&${ACCESS_OVERVIEW_GROUP_PARAMETER}=${targetId}`;
  }
  const isKnown = entities.some(({ type, slug }) => `${type}/${slug}` === entity);
  if (!isKnown || action === 'deleted') return undefined;
  if (entity.startsWith('globals/')) return `${adminRoute}/${entity}`;
  if (targetId === null) return undefined;
  return action === 'trashed'
    ? `${adminRoute}/${entity}/trash/${targetId}`
    : `${adminRoute}/${entity}/${targetId}`;
};

/** Where the request of an entry came from, a line each. */
/** Puts an entry into words. Values it does not know, from another version, are shown as stored. */
export const describeAuditEvent = (
  event: AuditEvent,
  context: DescriptionContext,
): DescribedAuditEvent => {
  const { locale, userNames } = context;
  const details = event.details as AuditDetails;
  const action = AUDIT_ACTIONS.find((value) => value === event.action);
  const area = AUDIT_AREAS.find((value) => value === event.area);
  const channel =
    event.channel in channelLabels
      ? channelLabels[event.channel as keyof typeof channelLabels]?.[locale]
      : event.channel;
  const userName =
    event.entity === 'collections/users' && event.targetId !== null
      ? userNames.get(event.targetId)
      : undefined;
  const flagName =
    event.entity === FEATURE_FLAGS_ENTITY && event.targetId !== null
      ? findFeatureFlagSwitch(event.targetId)?.label[locale]
      : undefined;
  const href = hrefOf(event, context);
  return {
    id: event.id,
    time: formatProtocolTime(event.createdAt, locale),
    person: event.actorName,
    roles: event.actorRoles
      .map((role) => (isRole(role) ? ROLE_LABELS[role][locale] : role))
      .join(', '),
    // the way in belongs to the person, and some entries have none
    channel: event.actorName === '' ? '' : (channel ?? ''),
    area: area === undefined ? event.area : areaLabels[area][locale],
    action: `${action === undefined ? event.action : actionLabels[action][locale]}${
      event.outcome === 'denied' ? ` (${texts.denied[locale]})` : ''
    }`,
    hasFailed: event.outcome === 'failed',
    summary: summarise(event.action, details, context),
    details: listDetails(event, details, locale, context.auditAddresses.get(event.id)),
    entity: entityLabel(event.entity, context),
    target: event.targetName ?? userName ?? flagName ?? event.targetId ?? '',
    ...(href === undefined ? {} : { href }),
  };
};

/** The entry as a row of the table, where the way in and the roles stand below the person. */
export const toProtocolEntry = ({
  roles,
  channel,
  ...entry
}: DescribedAuditEvent): ProtocolEntry => ({
  ...entry,
  personDetails: [channel, roles].filter((line) => line !== ''),
});
