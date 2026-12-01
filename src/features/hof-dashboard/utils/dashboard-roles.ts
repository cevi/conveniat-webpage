import type { RegionKey } from '@/config/regions';

/** What a user sees the dashboard as: the manager of a region, a Ressort, or the AVP of a Hof. */
export type DashboardRole =
  { kind: 'region'; region: RegionKey } | { kind: 'reviewer' } | { kind: 'avp' };

/** A role as one word, to choose it by and remember it. */
export const roleIdOf = (role: DashboardRole): string =>
  role.kind === 'region' ? role.region : role.kind;

/**
 * The role the dashboard opens in: the one chosen, else the one chosen last time, else the
 * first. Without a choice a link to a tab of a Hof opens the Hof, whatever else its reader is.
 */
export const roleToOpen = (
  roles: readonly DashboardRole[],
  {
    chosen,
    remembered,
    linksToHof,
  }: { chosen: string | undefined; remembered: string | undefined; linksToHof: boolean },
): DashboardRole | undefined => {
  const ofHof = roles.filter((role) => role.kind !== 'region');
  const candidates = chosen === undefined && linksToHof && ofHof.length > 0 ? ofHof : roles;
  const wanted = chosen ?? remembered;
  return candidates.find((role) => roleIdOf(role) === wanted) ?? candidates[0];
};
