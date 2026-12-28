import {
  getHeldLevel,
  reachesLevel,
  summariseArea,
} from '@/features/payload-cms/payload-cms/utils/access-levels';
import type {
  AccessOperation,
  AccessStatus,
  EntityAccess,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';

const access = (operations: Partial<Record<AccessOperation, AccessStatus>>): EntityAccess => ({
  operations,
  hiddenInAdmin: false,
});

const nothing = access({ read: 'denied', create: 'denied', update: 'denied', delete: 'denied' });

describe('getHeldLevel', () => {
  it('names the highest level the operations add up to', () => {
    expect(getHeldLevel(access({ read: 'granted' }), nothing)?.level).toBe('view');
    expect(getHeldLevel(access({ read: 'granted', update: 'granted' }), nothing)?.level).toBe(
      'edit',
    );
    expect(
      getHeldLevel(access({ read: 'granted', update: 'granted', create: 'granted' }), nothing)
        ?.level,
    ).toBe('manage');
  });

  it('counts a right to delete as managing, even without a right to create', () => {
    expect(
      getHeldLevel(access({ read: 'granted', update: 'granted', delete: 'granted' }), nothing)
        ?.level,
    ).toBe('manage');
  });

  it('counts reading old versions as viewing, because they hold the whole document', () => {
    expect(getHeldLevel(access({ readVersions: 'granted' }), nothing)?.level).toBe('view');
  });

  it('leaves out what every logged-in person has', () => {
    const everyone = access({ read: 'granted', create: 'granted' });

    expect(getHeldLevel(everyone, everyone)).toBeUndefined();
    expect(
      getHeldLevel(access({ read: 'granted', create: 'granted', update: 'granted' }), everyone)
        ?.level,
    ).toBe('edit');
  });

  it('marks a level that holds for some documents only', () => {
    expect(getHeldLevel(access({ read: 'conditional', update: 'conditional' }), nothing)).toEqual({
      level: 'edit',
      onlySomeEntries: true,
    });
    expect(getHeldLevel(access({ read: 'conditional', update: 'granted' }), nothing)).toEqual({
      level: 'edit',
      onlySomeEntries: false,
    });
  });
});

describe('reachesLevel', () => {
  it('lets a higher level answer for a lower one, and never the other way round', () => {
    expect(reachesLevel('manage', 'view')).toBe(true);
    expect(reachesLevel('view', 'edit')).toBe(false);
    expect(reachesLevel(undefined, 'view')).toBe(false);
  });
});

describe('summariseArea', () => {
  it('says a subject manages the whole area when it can do all anybody can', () => {
    expect(summariseArea(['manage', 'edit'], ['manage', 'edit'])).toEqual([
      { level: 'manage', isWhole: true, positions: [0, 1] },
    ]);
  });

  it('keeps different levels apart instead of rounding up to the highest', () => {
    expect(summariseArea(['view', 'manage'], ['manage', 'manage'])).toEqual([
      { level: 'manage', isWhole: false, positions: [1] },
      { level: 'view', isWhole: false, positions: [0] },
    ]);
  });

  it('shows a level held on every entry as the whole area', () => {
    expect(summariseArea(['view', 'view'], ['manage', 'manage'])).toEqual([
      { level: 'view', isWhole: true, positions: [0, 1] },
    ]);
  });

  it('is empty for a subject without a right in the area', () => {
    expect(summariseArea([undefined, undefined], ['manage', undefined])).toEqual([]);
  });
});
