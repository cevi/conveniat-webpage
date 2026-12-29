import type { ProtocolFilterField } from '@/features/payload-cms/payload-cms/components/protocol/protocol-filter-form';
import { ProtocolFilterForm } from '@/features/payload-cms/payload-cms/components/protocol/protocol-filter-form';
import type { ProtocolEntry } from '@/features/payload-cms/payload-cms/components/protocol/protocol-table';
import { ProtocolTable } from '@/features/payload-cms/payload-cms/components/protocol/protocol-table';
import { protocolTexts as texts } from '@/features/payload-cms/payload-cms/components/protocol/protocol-texts';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { cn } from '@/utils/tailwindcss-override';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Button, Gutter, SetStepNav } from '@payloadcms/ui';
import Link from 'next/link';
import type { AdminViewServerProps } from 'payload';
import { stringify } from 'qs-esm';
import type React from 'react';

/** How many entries a page shows. A view asks for one more, which says whether there are older. */
export const PROTOCOL_PAGE_SIZE = 50;

/** The filter that is a row of tabs, by its name in the address. */
interface ProtocolTabs {
  name: string;
  options: { value: string; label: string }[];
}

const TabLinks: React.FC<{
  tabs: ProtocolTabs;
  filters: Record<string, string>;
  route: string;
  allLabel: string;
}> = ({ tabs, filters, route, allLabel }) => (
  <nav className="flex flex-wrap gap-6 border-0 border-b border-solid border-(--theme-elevation-150)">
    {[{ value: undefined, label: allLabel }, ...tabs.options].map(({ value, label }) => {
      const isCurrent = value === filters[tabs.name];
      return (
        <Link
          key={value ?? 'all'}
          href={`${route}?${stringify({ ...filters, [tabs.name]: value })}`}
          prefetch={false}
          aria-current={isCurrent ? 'page' : undefined}
          className={cn(
            '-mb-px border-0 border-b-2 border-solid border-transparent py-2 text-(--theme-elevation-600) no-underline',
            {
              'border-(--theme-elevation-1000) font-semibold text-(--theme-elevation-1000)':
                isCurrent,
            },
          )}
        >
          {label}
        </Link>
      );
    })}
  </nav>
);

/**
 * A page of the admin panel that lists who did what, newest first: tabs, filters and a table in
 * one panel. The filters are the address. The view checks who may open it and reads the entries.
 */
export const ProtocolPage: React.FC<{
  viewProperties: AdminViewServerProps;
  title: string;
  intro: string;
  /** the address of the page, without its filters */
  route: string;
  filters: Record<string, string>;
  tabs: ProtocolTabs;
  fields: ProtocolFilterField[];
  /** the address of the export, for a protocol that has one */
  exportLink?: { url: string; label: string };
  entries: ProtocolEntry[];
  hasOlder: boolean;
  /** the entry this page starts after, if it is not the first */
  before: string | undefined;
}> = ({
  viewProperties: { initPageResult, params, searchParams, viewActions },
  title,
  intro,
  route,
  filters,
  tabs,
  fields,
  exportLink,
  entries,
  hasOlder,
  before,
}) => {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;
  const locale = getAdminLocale(i18n);
  const isFiltered = Object.keys(filters).length > 0;

  return (
    <DefaultTemplate
      i18n={i18n}
      {...(adminLocale === undefined ? {} : { locale: adminLocale })}
      {...(params === undefined ? {} : { params })}
      payload={payload}
      permissions={permissions}
      {...(searchParams === undefined ? {} : { searchParams })}
      {...(user === null ? {} : { user })}
      {...(viewActions === undefined ? {} : { viewActions })}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: title }]} />
      <Gutter className="flex flex-col gap-6 pt-8 pb-16">
        <div>
          <h1 className="mb-1 text-3xl font-bold">{title}</h1>
          <p className="m-0 max-w-3xl text-(--theme-elevation-600)">{intro}</p>
        </div>
        <TabLinks tabs={tabs} filters={filters} route={route} allLabel={texts.all[locale]} />
        <section className="rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
          <div className="border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-4">
            {/* filled once, so a link that changes the filters needs a new form */}
            <ProtocolFilterForm
              key={JSON.stringify(filters)}
              fields={fields}
              filters={filters}
              route={route}
              locale={locale}
            />
            {(isFiltered || exportLink !== undefined) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {isFiltered && (
                  <Button el="link" url={route} buttonStyle="pill" size="small" margin={false}>
                    {texts.reset[locale]}
                  </Button>
                )}
                {exportLink !== undefined && (
                  <Button
                    el="anchor"
                    url={exportLink.url}
                    buttonStyle="pill"
                    size="small"
                    margin={false}
                  >
                    {exportLink.label}
                  </Button>
                )}
              </div>
            )}
          </div>
          <div className="px-5 py-4">
            {entries.length === 0 ? (
              <p className="m-0 text-(--theme-elevation-600)">
                {(isFiltered ? texts.emptyFiltered : texts.empty)[locale]}
              </p>
            ) : (
              <ProtocolTable entries={entries} locale={locale} />
            )}
            {(before !== undefined || hasOlder) && (
              <nav className="mt-4 flex gap-6">
                {before !== undefined && (
                  <Link href={`${route}?${stringify(filters)}`} prefetch={false}>
                    {texts.newest[locale]}
                  </Link>
                )}
                {hasOlder && (
                  <Link
                    href={`${route}?${stringify({ ...filters, before: entries.at(-1)?.id })}`}
                    prefetch={false}
                  >
                    {texts.older[locale]}
                  </Link>
                )}
              </nav>
            )}
          </div>
        </section>
      </Gutter>
    </DefaultTemplate>
  );
};
