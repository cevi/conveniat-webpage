import { environmentVariables } from '@/config/environment-variables';
import { MaterialSetupForms } from '@/features/material/payload-cms/material-setup-forms';
import {
  getRoleGroupIds,
  hasAccessToThis,
  isFullAdmin,
  MATERIAL_DEPOT_ROLES,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import {
  FactRow,
  FactsPanel,
} from '@/features/payload-cms/payload-cms/components/shared/facts-panel';
import { InfoHint } from '@/features/payload-cms/payload-cms/components/shared/info-hint';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import prisma from '@/lib/db/prisma';
import type { StaticTranslationString } from '@/types/types';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Banner, Gutter, SetStepNav } from '@payloadcms/ui';
import { ExternalLinkIcon } from 'lucide-react';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps } from 'payload';
import type React from 'react';

const title: StaticTranslationString = {
  de: 'Materialdepot einrichten',
  en: 'Set up the material depot',
  fr: 'Configurer le dépôt de matériel',
};

const intro: StaticTranslationString = {
  de: 'Hier wird das Materialdepot einmal eingerichtet: Kategorien und der erste Katalog. Alles, was im Lager passiert – Anfragen bestätigen, vorbereiten, ausgeben, zurücknehmen, Schäden, Bestand und neue Artikel – erledigt das Materialteam in der App.',
  en: 'This is where the material depot is set up once: categories and the first catalogue. Everything that happens at the depot – confirming requests, preparing, handing out, taking back, damage, stock and new items – the material team does in the app.',
  fr: 'Ici, le dépôt de matériel est configuré une fois : catégories et premier catalogue. Tout ce qui se passe au dépôt – confirmer les demandes, préparer, remettre, reprendre, dégâts, stock et nouveaux articles – l’équipe matériel le fait dans l’app.',
};

const openApp: StaticTranslationString = {
  de: 'Materialdepot in der App öffnen',
  en: 'Open the material depot in the app',
  fr: 'Ouvrir le dépôt de matériel dans l’app',
};

const teamLabel: StaticTranslationString = {
  de: 'Materialteam',
  en: 'Material team',
  fr: 'Équipe matériel',
};

const ceviDatabaseGroup: StaticTranslationString = {
  de: 'Cevi.DB Gruppe',
  en: 'Cevi.DB group',
  fr: 'Groupe Cevi.DB',
};

const teamNote: StaticTranslationString = {
  de: 'dazu alle Admins',
  en: 'plus all admins',
  fr: 'plus tous les admins',
};

const teamNoteForAdmins: StaticTranslationString = {
  de: 'Cevi.DB-Gruppen aus CEVIDB_GROUP_MATERIAL_TEAM, dazu alle Admins',
  en: 'Cevi.DB groups from CEVIDB_GROUP_MATERIAL_TEAM, plus all admins',
  fr: 'Groupes Cevi.DB de CEVIDB_GROUP_MATERIAL_TEAM, plus tous les admins',
};

const noTeamGroup: StaticTranslationString = {
  de: 'keine Gruppe gesetzt, nur Admins',
  en: 'no group set, admins only',
  fr: 'aucun groupe, seulement les admins',
};

const itemsLabel: StaticTranslationString = {
  de: 'Artikel im Katalog',
  en: 'Items in the catalogue',
  fr: 'Articles au catalogue',
};

const hoefeLabel: StaticTranslationString = {
  de: 'Höfe, auf die ausgeliehen wird',
  en: 'Hofs that borrow material',
  fr: 'Hofs qui empruntent du matériel',
};

const openHoefe: StaticTranslationString = {
  de: 'Höfe verwalten',
  en: 'Manage the Hofs',
  fr: 'Gérer les Hofs',
};

const hoefeSource: StaticTranslationString = {
  de: 'Die Höfe kommen aus dem Cevi.DB-Abgleich («Anlässe automatisch aus Cevi.DB laden» unter Höfe). Leitende eines Hofs und alle, die für seine Anlässe angemeldet sind, sehen in der App, was ihr Hof ausgeliehen hat, und können Material für ihn anfragen. Das Materialteam bestätigt die Anfragen und gibt am Depot aus.',
  en: 'The Hofs come from the Cevi.DB sync (“Load events automatically from Cevi.DB” under Hofs). The leaders of a Hof and everyone registered for its events see in the app what their Hof has borrowed and can request material for it. The material team confirms the requests and hands out at the depot.',
  fr: 'Les Hofs viennent de la synchronisation Cevi.DB (« Charger les événements automatiquement depuis Cevi.DB » sous Hofs). Les responsables d’un Hof et toutes les personnes inscrites à ses événements voient dans l’app ce que leur Hof a emprunté et peuvent demander du matériel pour lui. L’équipe matériel confirme les demandes et remet le matériel au dépôt.',
};

const disabledWarning: StaticTranslationString = {
  de: 'Das Materialdepot ist auf dieser Instanz ausgeschaltet: die App zeigt es noch nicht.',
  en: 'The material depot is switched off on this instance: the app does not show it yet.',
  fr: 'Le dépôt de matériel est désactivé sur cette instance : l’app ne l’affiche pas encore.',
};

const disabledWarningForAdmins: StaticTranslationString = {
  de: 'FEATURE_ENABLE_MATERIAL_MANAGEMENT ist auf dieser Instanz aus: die App zeigt das Materialdepot noch nicht.',
  en: 'FEATURE_ENABLE_MATERIAL_MANAGEMENT is off on this instance: the app does not show the material depot yet.',
  fr: 'FEATURE_ENABLE_MATERIAL_MANAGEMENT est désactivé sur cette instance : l’app n’affiche pas encore le dépôt.',
};

const linkClass = 'inline-flex items-center gap-1.5 underline underline-offset-2';
const noteClass = 'mt-1 mb-0 max-w-3xl text-sm text-(--theme-elevation-600)';

/**
 * Admin view at `/admin/material-setup` for the one-off setup of the material depot. The
 * depot's data lives in Postgres, not in Payload, so this page reads it with Prisma and writes
 * through the server actions next to it. The material team and the full admins open it; it is
 * the only admin page the material team may use, the depot itself runs in the app.
 */
export default async function MaterialSetupView({
  initPageResult,
  params,
  searchParams,
  viewActions,
}: AdminViewServerProps): Promise<React.ReactElement> {
  const { req, permissions, visibleEntities, locale: adminLocale } = initPageResult;
  const { payload, i18n, user } = req;
  if (!hasAccessToThis({ req, requiredRoles: MATERIAL_DEPOT_ROLES })) {
    redirect(payload.config.routes.admin);
  }
  const locale = getAdminLocale(i18n);

  // One grouped count gives the items of every category and, summed, of the depot: a
  // `_count` of the relation would count the whole table once more beside `count()`.
  const [categories, itemsByCategory, hoefe] = await Promise.all([
    prisma.materialCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    prisma.materialItem.groupBy({ by: ['categoryId'], _count: { _all: true } }),
    payload.count({ collection: 'hoefe', overrideAccess: true }),
  ]);
  const itemCountByCategory = new Map(
    itemsByCategory.map((row) => [row.categoryId, row._count._all]),
  );
  const itemCount = itemsByCategory.reduce((sum, row) => sum + row._count._all, 0);
  const teamGroups = getRoleGroupIds(Roles.MaterialTeam);
  // only a full admin can act on a setting of the environment, so only they read its name
  const namesSettings = isFullAdmin({ req });

  return (
    <DefaultTemplate
      i18n={i18n}
      {...(adminLocale === undefined ? {} : { locale: adminLocale })}
      {...(params === undefined ? {} : { params })}
      payload={payload}
      permissions={permissions}
      {...(searchParams === undefined ? {} : { searchParams })}
      {...(user ? { user } : {})}
      {...(viewActions === undefined ? {} : { viewActions })}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: title[locale] }]} />
      <Gutter className="pt-8 pb-16">
        <h1 className="mb-1 text-3xl font-bold">{title[locale]}</h1>
        <p className="mb-4 max-w-3xl text-(--theme-elevation-600)">{intro[locale]}</p>
        {!environmentVariables.FEATURE_ENABLE_MATERIAL_MANAGEMENT && (
          <Banner type="warning">
            {(namesSettings ? disabledWarningForAdmins : disabledWarning)[locale]}
          </Banner>
        )}
        <FactsPanel>
          <FactRow label={teamLabel[locale]}>
            {teamGroups.length === 0 ? (
              noTeamGroup[locale]
            ) : (
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {teamGroups.map((groupId) => (
                  <a
                    key={groupId}
                    className={linkClass}
                    href={`${environmentVariables.HITOBITO_FORWARD_URL}/groups/${groupId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {ceviDatabaseGroup[locale]} {groupId}
                    <ExternalLinkIcon className="size-3.5" aria-hidden />
                  </a>
                ))}
              </span>
            )}
            <p className={noteClass}>{(namesSettings ? teamNoteForAdmins : teamNote)[locale]}</p>
          </FactRow>
          <FactRow label={itemsLabel[locale]}>
            {itemCount} ·{' '}
            <a className={linkClass} href="/app/material" target="_blank" rel="noreferrer">
              {openApp[locale]}
              <ExternalLinkIcon className="size-3.5" aria-hidden />
            </a>
          </FactRow>
          <FactRow
            label={hoefeLabel[locale]}
            hint={<InfoHint locale={locale}>{hoefeSource[locale]}</InfoHint>}
          >
            {hoefe.totalDocs} ·{' '}
            <a className={linkClass} href={`${payload.config.routes.admin}/collections/hoefe`}>
              {openHoefe[locale]}
            </a>
          </FactRow>
        </FactsPanel>
        <MaterialSetupForms
          locale={locale}
          categories={categories.map((category) => ({
            id: category.id,
            name: category.name,
            sortOrder: category.sortOrder,
            itemCount: itemCountByCategory.get(category.id) ?? 0,
          }))}
        />
      </Gutter>
    </DefaultTemplate>
  );
}
