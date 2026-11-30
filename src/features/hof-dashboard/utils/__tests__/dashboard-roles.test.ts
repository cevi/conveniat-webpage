import { roleToOpen, type DashboardRole } from '@/features/hof-dashboard/utils/dashboard-roles';

const BERN: DashboardRole = { kind: 'region', region: 'region_bern' };
const REVIEWER: DashboardRole = { kind: 'reviewer' };
const AVP: DashboardRole = { kind: 'avp' };
const ALL = [BERN, REVIEWER, AVP];

const nothing = { chosen: undefined, remembered: undefined, linksToHof: false };

describe('roleToOpen', () => {
  it('opens in the first role until another is chosen', () => {
    expect(roleToOpen(ALL, nothing)).toBe(BERN);
    expect(roleToOpen(ALL, { ...nothing, chosen: 'avp' })).toBe(AVP);
  });

  it('opens in the role chosen last time, and not one the user lost since', () => {
    expect(roleToOpen(ALL, { ...nothing, remembered: 'avp' })).toBe(AVP);
    expect(roleToOpen([BERN, REVIEWER], { ...nothing, remembered: 'avp' })).toBe(BERN);
  });

  it('follows a link to a tab of a Hof, in the remembered role where that one opens it', () => {
    const linked = { ...nothing, linksToHof: true };
    expect(roleToOpen(ALL, linked)).toBe(REVIEWER);
    expect(roleToOpen(ALL, { ...linked, remembered: 'region_bern' })).toBe(REVIEWER);
    expect(roleToOpen(ALL, { ...linked, remembered: 'avp' })).toBe(AVP);
    expect(roleToOpen([BERN], linked)).toBe(BERN);
  });

  it('lets a choice beat the link the page was opened with', () => {
    expect(roleToOpen(ALL, { ...nothing, chosen: 'region_bern', linksToHof: true })).toBe(BERN);
  });

  it('has no role to open without any', () => {
    expect(roleToOpen([], nothing)).toBeUndefined();
  });
});
