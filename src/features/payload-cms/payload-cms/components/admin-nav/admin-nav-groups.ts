import { environmentVariables } from '@/config/environment-variables';
import {
  FORUM_ZENTRALE_ROLES,
  getUserGroups,
  hasAccessToThisUser,
  HELPER_SHIFT_ROLES,
  MATERIAL_DEPOT_ROLES,
  Roles,
  STORY_EDITOR_ROLES,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { AdminPanelDashboardGroupKey } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { Locale, StaticTranslationString } from '@/types/types';
import type { ClientUser, StaticLabel, TypedUser } from 'payload';

/** A sidebar group as Payload's `groupNavItems` returns it. */
export interface AdminEntityGroup {
  label: string;
  entities: { slug: string; type: 'collections' | 'globals'; label: StaticLabel }[];
}

export interface AdminNavLink {
  id: string;
  href: string;
  label: string;
  /** a page of the app, which opens in a new tab and leaves the admin panel as it is */
  external?: boolean;
}

export interface AdminNavGroup {
  label: string;
  links: AdminNavLink[];
}

interface AdminViewLink {
  /** Path below the admin route, as the view is registered in `admin.components.views`. */
  path: string;
  /** `path` is a page of the app instead, opened in a new tab */
  inApp?: boolean;
  label: StaticTranslationString;
  group: AdminPanelDashboardGroupKey;
  /** Who gets the link. The view checks the same roles again before it renders. */
  requiredRoles: Roles[];
  /** listed before the collections of its group instead of after them */
  first?: boolean;
  /** the feature flag of a view that sends everyone away while its feature is off */
  isEnabled?: () => boolean;
}

/**
 * The custom admin views that have a sidebar entry. Payload only sorts collections and globals
 * into its sidebar groups, so a view is listed here to join one.
 */
const ADMIN_VIEW_LINKS: AdminViewLink[] = [
  {
    path: '/concept-overview',
    label: {
      de: 'Konzepte im Überblick',
      en: 'Concepts at a glance',
      fr: 'Concepts en bref',
    },
    group: 'BackofficeConcepts',
    requiredRoles: [Roles.FullAdmin],
    first: true,
    isEnabled: () => environmentVariables.FEATURE_ENABLE_CONCEPT_PAGES,
  },
  {
    // first in its group: the week at a glance, where the story team works
    path: '/story-board',
    label: { de: 'Story-Board', en: 'Story board', fr: 'Story-Board' },
    group: 'AppStory',
    requiredRoles: STORY_EDITOR_ROLES,
    first: true,
  },
  {
    path: '/access-overview',
    label: {
      de: 'Zugriff nach Cevi.DB-Gruppe',
      en: 'Access by Cevi.DB group',
      fr: 'Accès par groupe Cevi.DB',
    },
    group: 'BackofficePeople',
    requiredRoles: [Roles.FullAdmin],
  },
  {
    path: '/audit-log',
    label: { de: 'Protokoll', en: 'Audit log', fr: 'Journal d’audit' },
    group: 'BackofficePeople',
    requiredRoles: [Roles.FullAdmin],
  },
  {
    path: '/blocked-people',
    label: { de: 'Gesperrte Personen', en: 'Blocked people', fr: 'Personnes bloquées' },
    group: 'BackofficePeople',
    requiredRoles: [Roles.FullAdmin],
  },
  {
    path: '/merge-users',
    label: {
      de: 'Benutzer zusammenführen',
      en: 'Merge users',
      fr: 'Fusionner des utilisateurs',
    },
    group: 'BackofficePeople',
    requiredRoles: [Roles.FullAdmin],
  },
  {
    path: '/forum-protocol',
    label: { de: 'Forum-Protokoll', en: 'Forum protocol', fr: 'Protocole du forum' },
    group: 'AppOperations',
    requiredRoles: FORUM_ZENTRALE_ROLES,
  },
  {
    // the desk works in the app, which the Kernteam uses on its phone too
    path: '/app/forum/zentrale',
    inApp: true,
    label: { de: 'Forum-Zentrale', en: 'Forum Zentrale', fr: 'Zentrale du forum' },
    group: 'AppOperations',
    requiredRoles: FORUM_ZENTRALE_ROLES,
  },
  {
    // with the Schichteinsätze, whose planners set what each Hof takes on
    path: '/schicht-kontingente',
    label: {
      de: 'Schicht-Kontingente',
      en: 'Shift quotas',
      fr: 'Quotas de services',
    },
    group: 'AppHelpers',
    requiredRoles: HELPER_SHIFT_ROLES,
  },
  {
    // Listed whether or not the app has the feature on yet, so the depot can be set up before it
    // goes live; the page says which it is.
    path: '/material-setup',
    label: {
      de: 'Materialdepot einrichten',
      en: 'Set up material depot',
      fr: 'Configurer le dépôt de matériel',
    },
    group: 'BackofficeHoefeAndMaterial',
    requiredRoles: MATERIAL_DEPOT_ROLES,
  },
];

const translateLabel = (label: StaticLabel, locale: Locale): string =>
  typeof label === 'string' ? label : (label[locale] ?? label['de'] ?? '');

/** A custom view the user may open, with the sidebar group it joins. */
export interface AdminViewEntry {
  group: AdminPanelDashboardGroupKey;
  link: AdminNavLink;
  /** listed before the collections of its group instead of after them */
  first: boolean;
}

/**
 * The custom views the user's roles open, as links. The sidebar and the dashboard both list them
 * from here, so an admin finds a page in the same group in either place.
 */
export const listAdminViewEntries = ({
  user,
  locale,
  adminRoute,
}: {
  user: ClientUser | TypedUser | null | undefined;
  locale: Locale;
  adminRoute: string;
}): AdminViewEntry[] => {
  const userGroups = getUserGroups(user);
  return ADMIN_VIEW_LINKS.filter(
    (view) =>
      (view.isEnabled?.() ?? true) &&
      hasAccessToThisUser({ user: { groups: userGroups }, requiredRoles: view.requiredRoles }),
  ).map((view) => ({
    group: view.group,
    first: view.first === true,
    link: {
      id: `nav-view-${view.path.slice(1).replaceAll('/', '-')}`,
      href: view.inApp === true ? view.path : `${adminRoute}${view.path}`,
      label: view.label[locale],
      ...(view.inApp === true ? { external: true } : {}),
    },
  }));
};

/**
 * Turns Payload's sidebar groups into the links the admin nav renders and adds the custom views
 * the user may open to their group. A view whose group holds nothing else the user can see
 * opens that group at the end, which is how the material team gets its single entry.
 */
export const buildAdminNavGroups = ({
  entityGroups,
  user,
  locale,
  adminRoute,
}: {
  entityGroups: AdminEntityGroup[];
  user: ClientUser | TypedUser | null | undefined;
  locale: Locale;
  adminRoute: string;
}): AdminNavGroup[] => {
  const groups: AdminNavGroup[] = entityGroups.map(({ label, entities }) => ({
    label,
    links: entities.map((entity) => ({
      // the ids Payload gives the links of its own nav
      id: entity.type === 'globals' ? `nav-global-${entity.slug}` : `nav-${entity.slug}`,
      href: `${adminRoute}/${entity.type}/${entity.slug}`,
      label: translateLabel(entity.label, locale),
    })),
  }));

  for (const view of listAdminViewEntries({ user, locale, adminRoute })) {
    const groupLabel = AdminPanelDashboardGroups[view.group].label[locale];
    let group = groups.find((candidate) => candidate.label === groupLabel);
    if (group === undefined) {
      group = { label: groupLabel, links: [] };
      groups.push(group);
    }
    if (view.first) group.links.unshift(view.link);
    else group.links.push(view.link);
  }

  return groups;
};
