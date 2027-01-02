import { CONCEPT_PATH } from '@/features/concepts/constants';
import { canEditConcepts } from '@/features/concepts/payload-cms/concept-access';
import { conceptOverviewTexts as texts } from '@/features/concepts/payload-cms/concept-admin-texts';
import type {
  ConceptOverviewEntry,
  ConceptOverviewPage,
} from '@/features/concepts/payload-cms/concept-overview-data';
import { loadConceptOverview } from '@/features/concepts/payload-cms/concept-overview-data';
import { conceptText, formatConceptTime } from '@/features/concepts/texts';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { formatErrorText } from '@/utils/user-error-message';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Button, ExternalLinkIcon, Gutter, Pill, SetStepNav } from '@payloadcms/ui';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps } from 'payload';
import type React from 'react';

const CELL = 'px-5 py-3 text-left align-top';
const ROW =
  'border-0 border-b border-solid border-(--theme-elevation-100) last:border-b-0 align-top';

const Nothing: React.FC = () => <span className="text-(--theme-elevation-500)">–</span>;

const Panel: React.FC<{
  title: string;
  action?: React.ReactNode;
  /** says what is missing instead of an empty table */
  empty: string | undefined;
  columns: string[];
  children: React.ReactNode;
}> = ({ title, action, empty, columns, children }) => (
  <section className="mt-6 overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-3">
      <h2 className="m-0 text-base font-semibold">{title}</h2>
      {action}
    </div>
    {empty === undefined ? (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse">
          <thead>
            <tr className="border-0 border-b border-solid border-(--theme-elevation-100) text-(--theme-elevation-600)">
              {columns.map((column) => (
                <th key={column} className={cn(CELL, 'font-normal')}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    ) : (
      <p className="m-0 px-5 py-4 text-(--theme-elevation-600)">{empty}</p>
    )}
  </section>
);

const Count: React.FC<{ count: { open: number; total: number }; locale: Locale }> = ({
  count,
  locale,
}) => (count.total === 0 ? <Nothing /> : formatErrorText(texts.ofTotal[locale], count));

const PageRow: React.FC<{ page: ConceptOverviewPage; adminRoute: string; locale: Locale }> = ({
  page,
  adminRoute,
  locale,
}) => (
  <tr className={ROW}>
    <td className={CELL}>
      <Link href={`${adminRoute}/collections/concept-pages/${page.id}`}>{page.title}</Link>
      <div className="mt-1 text-sm">
        {page.isPublished ? (
          <a
            href={`${CONCEPT_PATH}/${page.slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-(--theme-elevation-600)"
          >
            {CONCEPT_PATH}/{page.slug}
            <ExternalLinkIcon />
          </a>
        ) : (
          <Pill size="small" pillStyle="light-gray">
            {texts.unpublished[locale]}
          </Pill>
        )}
      </div>
    </td>
    <td className={CELL}>
      {page.audience.length === 0 ? texts.onlyAdmins[locale] : page.audience.join(', ')}
    </td>
    <td className={CELL}>
      <Count count={page.tasks} locale={locale} />
    </td>
    <td className={CELL}>
      <Count count={page.questions} locale={locale} />
    </td>
    <td className={cn(CELL, 'whitespace-nowrap')}>
      {page.lastEntryAt === undefined ? <Nothing /> : formatConceptTime(page.lastEntryAt, locale)}
    </td>
  </tr>
);

const EntryRow: React.FC<{ entry: ConceptOverviewEntry; locale: Locale }> = ({ entry, locale }) => (
  <tr className={ROW}>
    <td className={cn(CELL, 'whitespace-nowrap')}>{formatConceptTime(entry.at, locale)}</td>
    <td className={CELL}>
      {entry.by}{' '}
      {entry.isGuest && (
        <Pill size="small" pillStyle="light">
          {conceptText('guest', locale)}
        </Pill>
      )}
    </td>
    <td className={CELL}>
      {entry.pageTitle}
      <div className="text-sm text-(--theme-elevation-600)">{entry.about}</div>
    </td>
    <td className={CELL}>
      <p className="m-0 line-clamp-4 max-w-xl whitespace-pre-line">{entry.text}</p>
    </td>
  </tr>
);

/**
 * Admin view at `/admin/concept-overview`: every concept page with who sees it and what is still
 * open, and the newest answers of all of them. For full admins, like the pages themselves.
 */
export default async function ConceptOverviewView({
  initPageResult,
  params,
  searchParams,
  viewActions,
}: AdminViewServerProps): Promise<React.ReactElement> {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;
  const adminRoute = payload.config.routes.admin;
  if (!user || !canEditConcepts({ req })) redirect(adminRoute);
  const locale = getAdminLocale(i18n);
  const { pages, newest } = await loadConceptOverview(payload, locale);

  return (
    <DefaultTemplate
      i18n={i18n}
      {...(adminLocale === undefined ? {} : { locale: adminLocale })}
      {...(params === undefined ? {} : { params })}
      payload={payload}
      permissions={permissions}
      {...(searchParams === undefined ? {} : { searchParams })}
      {...(viewActions === undefined ? {} : { viewActions })}
      user={user}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: texts.title[locale] }]} />
      <Gutter className="pt-8 pb-16">
        <h1 className="mb-1 text-3xl font-bold">{texts.title[locale]}</h1>
        <p className="mb-0 max-w-3xl text-(--theme-elevation-600)">{texts.intro[locale]}</p>
        <Panel
          title={texts.pages[locale]}
          action={
            <Button
              el="link"
              to={`${adminRoute}/collections/concept-pages/create`}
              margin={false}
              size="small"
            >
              {texts.newPage[locale]}
            </Button>
          }
          empty={pages.length === 0 ? texts.noPages[locale] : undefined}
          columns={(['page', 'audience', 'openTasks', 'openQuestions', 'lastEntry'] as const).map(
            (key) => texts[key][locale],
          )}
        >
          {pages.map((page) => (
            <PageRow key={page.id} page={page} adminRoute={adminRoute} locale={locale} />
          ))}
        </Panel>
        <Panel
          title={texts.newest[locale]}
          empty={newest.length === 0 ? texts.noEntries[locale] : undefined}
          columns={(['time', 'person', 'about', 'text'] as const).map((key) => texts[key][locale])}
        >
          {newest.map((entry) => (
            <EntryRow key={entry.id} entry={entry} locale={locale} />
          ))}
        </Panel>
      </Gutter>
    </DefaultTemplate>
  );
}
