import type {
  AdminPanelArea,
  AdminPanelDashboardGroupKey,
} from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import {
  AdminPanelAreas,
  AdminPanelDashboardGroups,
} from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { AdminAreaRow } from '@/features/payload-cms/payload-cms/components/admin-areas-list';
import { AdminAreasList } from '@/features/payload-cms/payload-cms/components/admin-areas-list';
import type { AdminViewEntry } from '@/features/payload-cms/payload-cms/components/admin-nav/admin-nav-groups';
import { listAdminViewEntries } from '@/features/payload-cms/payload-cms/components/admin-nav/admin-nav-groups';
import type { AdminEntity } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import {
  getAdminLocale,
  isHiddenInAdmin,
  listAdminEntities,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale, StaticTranslationString } from '@/types/types';
import type { SanitizedPermissions, WidgetServerProps } from 'payload';
import type React from 'react';

const AREA_ORDER: AdminPanelArea[] = ['webpage', 'app', 'backoffice'];

const areaDescriptions: Record<AdminPanelArea, StaticTranslationString> = {
  webpage: {
    de: 'Die öffentliche Webseite: Seiten, Medien und Formulare.',
    en: 'The public website: pages, media and forms.',
    fr: 'Le site web public : pages, médias et formulaires.',
  },
  app: {
    de: 'Inhalte und Betrieb der App für Teilnehmende und Helfende.',
    en: 'Content and operation of the app for participants and helpers.',
    fr: "Contenu et exploitation de l'app pour les participants et les helpers.",
  },
  backoffice: {
    de: 'Personen, Rechnungen und technische Verwaltung.',
    en: 'People, billing and technical administration.',
    fr: 'Personnes, facturation et administration technique.',
  },
};

const otherGroupName: StaticTranslationString = { de: 'Weitere', en: 'Other', fr: 'Autres' };

/** The user can open the entity but not change it. */
const isReadOnly = (entity: AdminEntity, permissions: SanitizedPermissions): boolean =>
  !permissions[entity.type]?.[entity.slug]?.update;

const canRead = (entity: AdminEntity, permissions: SanitizedPermissions): boolean =>
  Boolean(permissions[entity.type]?.[entity.slug]?.read);

interface GroupColumn {
  key: AdminPanelDashboardGroupKey | 'other';
  name: StaticTranslationString;
  rows: AdminAreaRow[];
}

interface AreaColumn {
  area: AdminPanelArea;
  groups: GroupColumn[];
}

/**
 * Groups what the current user can open by area and sidebar group, in sidebar order: the
 * collections and globals, and the custom views where the sidebar puts them.
 */
const buildAreaColumns = (
  entities: AdminEntity[],
  views: AdminViewEntry[],
  toRow: (entity: AdminEntity) => AdminAreaRow,
): AreaColumn[] => {
  const groupKeys = Object.keys(AdminPanelDashboardGroups) as AdminPanelDashboardGroupKey[];
  const viewRow = ({ link }: AdminViewEntry): AdminAreaRow => ({
    key: link.id,
    href: link.href,
    label: link.label,
    readOnly: false,
    external: link.external === true,
  });

  return AREA_ORDER.map((area) => {
    const groups: GroupColumn[] = groupKeys
      .filter((key) => AdminPanelDashboardGroups[key].area === area)
      .map((key) => {
        const ofGroup = views.filter((view) => view.group === key);
        return {
          key,
          name: AdminPanelDashboardGroups[key].name,
          rows: [
            ...ofGroup.filter((view) => view.first).map((view) => viewRow(view)),
            ...entities.filter((entity) => entity.groupKey === key).map((entity) => toRow(entity)),
            ...ofGroup.filter((view) => !view.first).map((view) => viewRow(view)),
          ],
        };
      });

    if (area === 'backoffice') {
      groups.push({
        key: 'other',
        name: otherGroupName,
        rows: entities
          .filter((entity) => entity.groupKey === undefined)
          .map((entity) => toRow(entity)),
      });
    }

    return { area, groups: groups.filter((group) => group.rows.length > 0) };
  }).filter((column) => column.groups.length > 0);
};

/**
 * Dashboard widget that lists every collection, global and custom view the current user can
 * open, sorted into the three areas of the admin panel, and marks what they can only read.
 */
export default function AdminAreasWidget({
  req,
  permissions,
}: WidgetServerProps): React.ReactElement {
  const { payload, i18n, user } = req;
  const locale: Locale = getAdminLocale(i18n);
  const adminRoute = payload.config.routes.admin;

  const visibleEntities = listAdminEntities(payload.config, i18n).filter(
    (entity) => !isHiddenInAdmin(entity, user) && canRead(entity, permissions),
  );
  const columns = buildAreaColumns(
    visibleEntities,
    listAdminViewEntries({ user, locale, adminRoute }),
    (entity) => ({
      key: `${entity.type}-${entity.slug}`,
      href: `${adminRoute}/${entity.type}/${entity.slug}`,
      label: entity.label,
      readOnly: isReadOnly(entity, permissions),
      external: false,
    }),
  );

  return (
    <AdminAreasList
      locale={locale}
      areas={columns.map(({ area, groups }) => ({
        key: area,
        name: AdminPanelAreas[area][locale],
        description: areaDescriptions[area][locale],
        groups: groups.map((group) => ({ ...group, name: group.name[locale] })),
      }))}
    />
  );
}
