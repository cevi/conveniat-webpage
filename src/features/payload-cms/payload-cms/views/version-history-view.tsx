import type { PublishingStatusType } from '@/features/payload-cms/payload-cms/components/multi-lang-publishing/type';
import { SelectVersionButton } from '@/features/payload-cms/payload-cms/components/version-history/select-version-button';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type {
  Publication,
  VersionEntry,
} from '@/features/payload-cms/payload-cms/utils/version-history';
import {
  groupVersionHistory,
  toVersionEntry,
} from '@/features/payload-cms/payload-cms/utils/version-history';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Button, Gutter, Pill, SetDocumentStepNav } from '@payloadcms/ui';
import { formatDate } from '@payloadcms/ui/shared';
import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { DocumentViewServerProps } from 'payload';
import { formatAdminURL } from 'payload/shared';
import type React from 'react';

const languagesTitle: StaticTranslationString = {
  de: 'Stand pro Sprache',
  en: 'Status by language',
  fr: 'État par langue',
};

const dateLabel: StaticTranslationString = { de: 'Datum', en: 'Date', fr: 'Date' };

const languagesLabel: StaticTranslationString = { de: 'Sprachen', en: 'Languages', fr: 'Langues' };

const savedByLabel: StaticTranslationString = {
  de: 'Gespeichert von',
  en: 'Saved by',
  fr: 'Enregistré par',
};

const pendingTitle: StaticTranslationString = {
  de: 'Noch nicht veröffentlicht',
  en: 'Not published yet',
  fr: 'Pas encore publié',
};

const pendingDescription: StaticTranslationString = {
  de: 'Gespeicherte Änderungen, die nur im Adminpanel sichtbar sind.',
  en: 'Saved changes that are only visible in the admin panel.',
  fr: "Modifications enregistrées, visibles uniquement dans le panneau d'administration.",
};

const liveTitle: StaticTranslationString = { de: 'Live', en: 'Live', fr: 'En ligne' };

const liveDescription: StaticTranslationString = {
  de: 'Dieser Stand gilt auf der Webseite und in der App.',
  en: 'This is what the website and the app use.',
  fr: 'Cet état est celui du site web et de l’app.',
};

const earlierTitle: StaticTranslationString = {
  de: 'Frühere Veröffentlichungen',
  en: 'Earlier publications',
  fr: 'Publications précédentes',
};

const draftLabel: StaticTranslationString = { de: 'Entwurf', en: 'Draft', fr: 'Brouillon' };

const publishedLabel: StaticTranslationString = {
  de: 'Veröffentlicht',
  en: 'Published',
  fr: 'Publié',
};

const notPublishedLabel: StaticTranslationString = {
  de: 'Nicht veröffentlicht',
  en: 'Not published',
  fr: 'Non publié',
};

const pendingChangesLabel: StaticTranslationString = {
  de: 'Unveröffentlichte Änderungen',
  en: 'Unpublished changes',
  fr: 'Modifications non publiées',
};

const outdatedLabel: StaticTranslationString = {
  de: 'Deutsch seither geändert',
  en: 'German changed since',
  fr: 'Allemand modifié depuis',
};

const autosavedLabel: StaticTranslationString = {
  de: 'automatisch gespeichert',
  en: 'autosaved',
  fr: 'enregistré automatiquement',
};

const compareWithLiveLabel: StaticTranslationString = {
  de: 'Mit Live-Stand vergleichen',
  en: 'Compare with live',
  fr: 'Comparer avec la version en ligne',
};

const showChangesLabel: StaticTranslationString = {
  de: 'Änderungen ansehen',
  en: 'View changes',
  fr: 'Voir les modifications',
};

const liveLocalesLabel: StaticTranslationString = {
  de: 'Sprachen, die mit diesem Stand live waren',
  en: 'Languages that were live with this version',
  fr: 'Langues en ligne avec cette version',
};

const draftsBeforeLabel: Record<Locale, (count: number) => string> = {
  de: (count) => (count === 1 ? '1 Entwurf davor' : `${count} Entwürfe davor`),
  en: (count) => (count === 1 ? '1 draft before it' : `${count} drafts before it`),
  fr: (count) => (count === 1 ? '1 brouillon avant' : `${count} brouillons avant`),
};

/** A version as the list prints it: every value already formatted. */
interface VersionLine {
  id: string;
  href: string;
  timestamp: string;
  /** Who saved it, unknown to a reader who may not read users. */
  editorName: string | undefined;
  /** Set when Payload saved the draft on its own. */
  autosaved: boolean;
}

interface VersionRowData extends VersionLine {
  publishedLocales: string[];
  drafts: VersionLine[];
}

/** When, who, the languages, then the way to open it. A phone shows them under each other. */
const COLUMNS = 'grid gap-x-6 gap-y-1 px-5 md:grid-cols-[11rem_minmax(0,1fr)_7rem_11rem]';

const readPublishingStatus = (value: unknown): PublishingStatusType => {
  if (typeof value !== 'object' || value === null) return {};
  return value as PublishingStatusType;
};

/*
 * The pieces below are functions that return markup, not components. As components, every row
 * adds entries to the debug info React keeps in development, and its Flight client then copies
 * that list between rows until the browser tab runs out of memory.
 */

/**
 * A version's timestamp: the link that opens it, or inside the "more versions" drawer of
 * Payload's version view the way to pick it as the version to compare with.
 */
const renderTimestamp = (
  line: VersionLine,
  picksVersion: boolean,
  className?: string,
): React.ReactNode =>
  picksVersion ? (
    <SelectVersionButton versionId={line.id}>{line.timestamp}</SelectVersionButton>
  ) : (
    <Link href={line.href} prefetch={false} className={className}>
      {line.timestamp}
    </Link>
  );

const renderEditor = (line: VersionLine, locale: Locale): React.ReactNode => (
  <span className="min-w-0">
    {line.editorName ?? <span className="text-(--theme-elevation-400)">–</span>}
    {line.autosaved && (
      <span className="block text-xs text-(--theme-elevation-600)">{autosavedLabel[locale]}</span>
    )}
  </span>
);

/** The drafts behind a row, closed until someone asks for them. */
const renderFoldedDrafts = (
  drafts: VersionLine[],
  locale: Locale,
  picksVersion: boolean,
): React.ReactNode => {
  if (drafts.length === 0) return;

  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-5 pb-3 text-(--theme-elevation-600) select-none hover:text-(--theme-elevation-1000) [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon className="size-4 shrink-0 group-open:rotate-90" aria-hidden />
        {draftsBeforeLabel[locale](drafts.length)}
      </summary>
      <ul className="m-0 list-none bg-(--theme-elevation-50) p-0">
        {drafts.map((draft) => (
          <li
            key={draft.id}
            className={cn(
              COLUMNS,
              'border-0 border-t border-solid border-(--theme-elevation-150) py-3',
            )}
          >
            <span className="pl-6">{renderTimestamp(draft, picksVersion)}</span>
            <span className="max-md:pl-6">{renderEditor(draft, locale)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
};

const renderVersionRow = ({
  row,
  actionLabel,
  locale,
  picksVersion,
}: {
  row: VersionRowData;
  /** Left out where the bar of the panel already holds the action. */
  actionLabel?: string;
  locale: Locale;
  picksVersion: boolean;
}): React.ReactNode => (
  <li
    key={row.id}
    className="border-0 border-t border-solid border-(--theme-elevation-150) first:border-t-0"
  >
    <div className={cn(COLUMNS, 'items-start py-3')}>
      <span>{renderTimestamp(row, picksVersion, 'font-semibold')}</span>
      {renderEditor(row, locale)}
      <span
        className={cn('flex flex-wrap gap-1', {
          'max-md:hidden': row.publishedLocales.length === 0,
        })}
        title={row.publishedLocales.length > 0 ? liveLocalesLabel[locale] : undefined}
      >
        {row.publishedLocales.map((code) => (
          <Pill key={code} pillStyle="light-gray" size="small">
            {code.toUpperCase()}
          </Pill>
        ))}
      </span>
      {!picksVersion && actionLabel !== undefined && (
        <Link href={row.href} prefetch={false} className="md:text-right">
          {actionLabel}
        </Link>
      )}
    </div>
    {renderFoldedDrafts(row.drafts, locale, picksVersion)}
  </li>
);

const PANEL =
  'overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) shadow-sm';

/** The versions in one state, which the bar names. */
const renderHistorySection = ({
  title,
  description,
  action,
  pillStyle,
  pillLabel,
  hasColumnHeadings = false,
  rows,
  locale,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  pillStyle: 'warning' | 'success' | 'light-gray';
  pillLabel: string;
  /** For a list. A single version explains itself. */
  hasColumnHeadings?: boolean;
  rows: React.ReactNode;
  locale: Locale;
}): React.ReactNode => (
  <section className={cn(PANEL, 'mt-6 bg-(--theme-elevation-0)')}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-3">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="m-0 text-lg font-semibold">{title}</h2>
          <Pill pillStyle={pillStyle} size="small">
            {pillLabel}
          </Pill>
        </div>
        {description !== undefined && (
          <p className="m-0 text-(--theme-elevation-600)">{description}</p>
        )}
      </div>
      {action}
    </div>
    {hasColumnHeadings && (
      <div
        className={cn(
          COLUMNS,
          'border-0 border-b border-solid border-(--theme-elevation-150) py-2 text-(--theme-elevation-600) max-md:hidden',
        )}
      >
        <span>{dateLabel[locale]}</span>
        <span>{savedByLabel[locale]}</span>
        <span>{languagesLabel[locale]}</span>
      </div>
    )}
    <ul className="m-0 list-none p-0">{rows}</ul>
  </section>
);

/** Per language: is it live, and does the live page lag behind the draft. */
const renderLanguageStatus = (
  locales: { code: string; label: string }[],
  status: PublishingStatusType,
  locale: Locale,
): React.ReactNode => (
  <section
    className={cn(
      PANEL,
      'flex flex-wrap items-center gap-x-8 gap-y-2 bg-(--theme-elevation-50) px-5 py-3',
    )}
  >
    <h2 className="m-0 text-lg font-semibold max-md:w-full">{languagesTitle[locale]}</h2>
    {locales.map(({ code, label }) => {
      const state = status[code];
      return (
        <span key={code} className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-(--theme-elevation-600)">{label}</span>
          {state?.published === true ? (
            <Pill pillStyle="success" size="small">
              {liveTitle[locale]}
            </Pill>
          ) : (
            <Pill pillStyle="light-gray" size="small">
              {notPublishedLabel[locale]}
            </Pill>
          )}
          {state?.published === true && state.pendingChanges && (
            <Pill pillStyle="warning" size="small">
              {pendingChangesLabel[locale]}
            </Pill>
          )}
          {state?.outdated === true && (
            <Pill pillStyle="warning" size="small">
              {outdatedLabel[locale]}
            </Pill>
          )}
        </span>
      );
    })}
  </section>
);

/**
 * The version history of a localized document.
 *
 * Replaces Payload's flat table of versions, where an autosave and the publication of the same
 * content are two unrelated rows and nothing says which of them is on the website. Here the
 * history is split into what is not published yet, what is live, and what was live before, and
 * the drafts are folded under the publication they led to.
 *
 * Opening a row compares that version against the publication before it: rendered side by side
 * where the collection has a page view, in Payload's own version view everywhere else.
 */
const VersionHistoryView: React.FC<DocumentViewServerProps> = async ({
  doc,
  hasPublishedDoc,
  initPageResult: { collectionConfig, docID, req },
  routeSegments,
  // Set when Payload's version view renders this list in its "more versions" drawer.
  versions: { disableGutter = false, useVersionDrawerCreatedAtCell: picksVersion = false } = {},
}) => {
  if (collectionConfig === undefined || docID === undefined) notFound();

  const { i18n, payload, user } = req;
  const { config } = payload;
  const locale = getAdminLocale(i18n);
  const isTrashed = routeSegments[2] === 'trash';

  const versions = await payload.findVersions({
    collection: collectionConfig.slug,
    // populates the editor, cut down to a name by the `defaultPopulate` of the users collection
    depth: 1,
    locale: 'all',
    overrideAccess: false,
    pagination: false,
    req,
    select: {
      autosave: true,
      createdAt: true,
      updatedAt: true,
      version: { _status: true, _localized_status: true, lastEditedByUser: true },
    },
    sort: '-updatedAt',
    user,
    where: { and: [{ parent: { equals: docID } }, { snapshot: { not_equals: true } }] },
  });

  const { pending, publications } = groupVersionHistory(
    versions.docs.map((version) => toVersionEntry(version)).filter((entry) => entry !== undefined),
  );

  // A collection that can render its versions opens them rendered. Payload answers every path
  // below a trashed document's versions with its own view, so those keep going there.
  const editViews = collectionConfig.admin.components?.views?.edit;
  const hasPageView = editViews !== undefined && 'versionPreview' in editViews && !isTrashed;

  const toLine = (version: VersionEntry, compareWithId?: string): VersionLine => ({
    id: version.id,
    href: formatAdminURL({
      adminRoute: config.routes.admin,
      path: `/collections/${collectionConfig.slug}/${isTrashed ? 'trash/' : ''}${docID}/versions/${version.id}${
        hasPageView ? '/preview' : ''
      }${compareWithId === undefined ? '' : `?versionFrom=${compareWithId}`}`,
    }),
    timestamp: formatDate({
      date: version.updatedAt,
      i18n,
      pattern: config.admin.dateFormat,
      timezone: config.admin.timezones.defaultTimezone,
    }),
    editorName: version.editorName,
    autosaved: version.autosave && version.status === 'draft',
  });

  // Opening a publication compares it against the one before, so the diff covers its drafts.
  const publicationRows = publications.map((publication: Publication, index): VersionRowData => ({
    ...toLine(publication.version, publications[index + 1]?.version.id),
    publishedLocales: publication.version.publishedLocales,
    drafts: publication.drafts.map((draft) => toLine(draft)),
  }));

  // `_status` says whether the document as a whole is published, which is what makes the
  // newest publication the live one. After an unpublish there is none.
  const liveRows = hasPublishedDoc ? publicationRows.slice(0, 1) : [];
  const earlierRows = publicationRows.slice(liveRows.length);

  const [pendingHead, ...pendingDrafts] = pending;
  const pendingRow: VersionRowData | undefined =
    pendingHead === undefined
      ? undefined
      : {
          ...toLine(pendingHead, publications[0]?.version.id),
          // A draft carries the status of the document it was saved from, which says nothing
          // about the draft itself.
          publishedLocales: [],
          drafts: pendingDrafts.map((draft) => toLine(draft)),
        };

  const locales =
    config.localization === false
      ? []
      : config.localization.locales.map(({ code, label }) => ({
          code,
          label: typeof label === 'string' ? label : (label[locale] ?? code),
        }));

  const history = (
    <>
      {locales.length > 0 &&
        renderLanguageStatus(locales, readPublishingStatus(doc['publishingStatus']), locale)}

      {versions.docs.length === 0 && (
        <p className="mt-6 mb-0 text-(--theme-elevation-600)">
          {i18n.t('version:noFurtherVersionsFound')}
        </p>
      )}

      {pendingRow !== undefined &&
        renderHistorySection({
          title: pendingTitle[locale],
          description: pendingDescription[locale],
          action: !picksVersion && (
            <Button el="link" to={pendingRow.href} size="small" margin={false}>
              {liveRows.length > 0 ? compareWithLiveLabel[locale] : showChangesLabel[locale]}
            </Button>
          ),
          pillStyle: 'warning',
          pillLabel: draftLabel[locale],
          rows: renderVersionRow({ row: pendingRow, locale, picksVersion }),
          locale,
        })}

      {liveRows.length > 0 &&
        renderHistorySection({
          title: liveTitle[locale],
          description: liveDescription[locale],
          pillStyle: 'success',
          pillLabel: publishedLabel[locale],
          rows: liveRows.map((row) =>
            renderVersionRow({ row, actionLabel: showChangesLabel[locale], locale, picksVersion }),
          ),
          locale,
        })}

      {earlierRows.length > 0 &&
        renderHistorySection({
          title: earlierTitle[locale],
          pillStyle: 'light-gray',
          pillLabel: publishedLabel[locale],
          hasColumnHeadings: true,
          rows: earlierRows.map((row) =>
            renderVersionRow({ row, actionLabel: showChangesLabel[locale], locale, picksVersion }),
          ),
          locale,
        })}
    </>
  );

  return (
    <>
      <SetDocumentStepNav
        collectionSlug={collectionConfig.slug}
        id={docID}
        isTrashed={isTrashed}
        pluralLabel={collectionConfig.labels.plural}
        useAsTitle={collectionConfig.admin.useAsTitle}
        view={i18n.t('version:versions')}
      />
      <main className="versions">
        {/* Payload's drawer brings a gutter of its own. */}
        {disableGutter ? history : <Gutter className="versions__wrap mt-4">{history}</Gutter>}
      </main>
    </>
  );
};

export default VersionHistoryView;
