import { isFullAdmin } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AuditEventTable } from '@/features/payload-cms/payload-cms/audit-log/audit-event-table';
import {
  AUDIT_ACTIONS,
  AUDIT_AREAS,
  AUDIT_LOG_ENTITY,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import type { AuditLogFilters } from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import {
  findAuditEvents,
  findTargetUserNames,
  parseAuditLogFilters,
  toAuditEventWhere,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import {
  actionLabels,
  areaLabels,
  auditLogTexts as texts,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import { describeAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import { isFirstRead } from '@/features/payload-cms/payload-cms/audit-log/first-read';
import {
  auditActorOf,
  recordAuditEventIfPossible,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import {
  getAdminLocale,
  listAdminEntities,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Gutter, SetStepNav } from '@payloadcms/ui';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps, PayloadRequest } from 'payload';
import { stringify } from 'qs-esm';
import type React from 'react';

const PAGE_SIZE = 50;

const fieldClassName =
  'h-10 rounded-(--style-radius-s) border border-solid border-(--theme-elevation-150) bg-(--theme-input-bg) px-2 text-(--theme-text)';

const recordOpening = async (request: PayloadRequest): Promise<void> => {
  if (request.headers.get('next-router-prefetch') !== null) return;
  const actor = auditActorOf(request);
  if (!(await isFirstRead(actor.actorId, AUDIT_LOG_ENTITY))) return;
  await recordAuditEventIfPossible({
    ...actor,
    area: 'log',
    action: 'opened',
    entity: AUDIT_LOG_ENTITY,
  });
};

const AreaLinks: React.FC<{ filters: AuditLogFilters; route: string; locale: Locale }> = ({
  filters: { area: current, ...others },
  route,
  locale,
}) => (
  <nav className="flex flex-wrap gap-6 border-0 border-b border-solid border-(--theme-elevation-150)">
    {([undefined, ...AUDIT_AREAS] as const).map((area) => (
      <Link
        key={area ?? 'all'}
        href={`${route}?${stringify({ ...others, area })}`}
        prefetch={false}
        aria-current={area === current ? 'page' : undefined}
        className={cn(
          '-mb-px border-0 border-b-2 border-solid border-transparent py-2 text-(--theme-elevation-600) no-underline',
          {
            'border-(--theme-elevation-1000) font-semibold text-(--theme-elevation-1000)':
              area === current,
          },
        )}
      >
        {area === undefined ? texts.all[locale] : areaLabels[area][locale]}
      </Link>
    ))}
  </nav>
);

const TextFilter: React.FC<{
  name: 'person' | 'target' | 'from' | 'until';
  label: string;
  type?: 'date' | 'text';
  filters: AuditLogFilters;
}> = ({ name, label, type = 'text', filters }) => (
  <label className="flex flex-col gap-1 text-sm">
    {label}
    <input type={type} name={name} defaultValue={filters[name] ?? ''} className={fieldClassName} />
  </label>
);

/** A plain GET form: the filters are the address, so a filtered view can be shared. */
const Filters: React.FC<{
  filters: AuditLogFilters;
  route: string;
  apiRoute: string;
  locale: Locale;
}> = ({ filters, route, apiRoute, locale }) => (
  // the form is filled once, so a link that changes the filters needs a new one
  <form
    key={JSON.stringify(filters)}
    method="get"
    action={route}
    className="flex flex-wrap items-end gap-3"
  >
    {filters.area !== undefined && <input type="hidden" name="area" value={filters.area} />}
    <TextFilter name="person" label={texts.person[locale]} filters={filters} />
    <label className="flex flex-col gap-1 text-sm">
      {texts.what[locale]}
      <select name="action" defaultValue={filters.action ?? ''} className={fieldClassName}>
        <option value="">{texts.all[locale]}</option>
        {AUDIT_ACTIONS.map((action) => (
          <option key={action} value={action}>
            {actionLabels[action][locale]}
          </option>
        ))}
      </select>
    </label>
    <TextFilter name="target" label={texts.targetId[locale]} filters={filters} />
    <TextFilter name="from" type="date" label={texts.from[locale]} filters={filters} />
    <TextFilter name="until" type="date" label={texts.until[locale]} filters={filters} />
    <button
      type="submit"
      className="h-10 cursor-pointer rounded-(--style-radius-s) border-0 bg-(--theme-elevation-800) px-4 text-(--theme-elevation-0)"
    >
      {texts.filter[locale]}
    </button>
    <Link href={route} prefetch={false} className="flex h-10 items-center underline">
      {texts.reset[locale]}
    </Link>
    <a
      href={`${apiRoute}/audit-log/export-csv?${stringify(filters)}`}
      className="flex h-10 items-center underline md:ml-auto"
    >
      {texts.exportCsv[locale]}
    </a>
  </form>
);

/**
 * Admin view at `/admin/audit-log`: the audit log, newest first. Read only; the table refuses
 * every change. Only full admins may open it; everyone else is sent back to the dashboard.
 */
export default async function AuditLogView({
  initPageResult,
  params,
  searchParams,
}: AdminViewServerProps): Promise<React.ReactElement> {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;
  const { admin: adminRoute, api: apiRoute } = payload.config.routes;
  if (!user || !isFullAdmin({ req })) redirect(adminRoute);
  const locale = getAdminLocale(i18n);
  const route = `${adminRoute}/audit-log`;

  const parameter = (name: string): string | undefined => {
    const value = searchParams?.[name];
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const filters = parseAuditLogFilters(parameter);
  const before = parameter('before');

  await recordOpening(req);
  const events = await findAuditEvents(toAuditEventWhere(filters), PAGE_SIZE + 1, before);
  const shown = events.slice(0, PAGE_SIZE);
  const context = {
    entities: listAdminEntities(payload.config, i18n),
    userNames: await findTargetUserNames(shown),
    adminRoute,
    locale,
  };

  return (
    <DefaultTemplate
      i18n={i18n}
      {...(adminLocale === undefined ? {} : { locale: adminLocale })}
      {...(params === undefined ? {} : { params })}
      payload={payload}
      permissions={permissions}
      {...(searchParams === undefined ? {} : { searchParams })}
      user={user}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: texts.title[locale] }]} />
      <Gutter className="flex flex-col gap-6 pt-8 pb-16">
        <div>
          <h1 className="mb-1 text-3xl font-bold">{texts.title[locale]}</h1>
          <p className="m-0 max-w-3xl text-(--theme-elevation-600)">{texts.intro[locale]}</p>
        </div>
        <AreaLinks filters={filters} route={route} locale={locale} />
        <Filters filters={filters} route={route} apiRoute={apiRoute} locale={locale} />
        {shown.length === 0 ? (
          <p className="m-0 text-(--theme-elevation-600)">{texts.empty[locale]}</p>
        ) : (
          <AuditEventTable
            events={shown.map((event) => describeAuditEvent(event, context))}
            locale={locale}
          />
        )}
        <nav className="flex gap-6">
          {before !== undefined && (
            <Link href={`${route}?${stringify(filters)}`} prefetch={false} className="underline">
              {texts.newest[locale]}
            </Link>
          )}
          {events.length > PAGE_SIZE && (
            <Link
              href={`${route}?${stringify({ ...filters, before: shown.at(-1)?.id })}`}
              prefetch={false}
              className="underline"
            >
              {texts.older[locale]}
            </Link>
          )}
        </nav>
      </Gutter>
    </DefaultTemplate>
  );
}
