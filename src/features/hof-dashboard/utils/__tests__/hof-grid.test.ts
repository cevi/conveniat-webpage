import type {
  HofGridState,
  HofOverviewForm,
  HofOverviewRow,
} from '@/features/hof-dashboard/api/hof-overview';
import {
  addressesOf,
  formToStartWith,
  gridRows,
  handedInCount,
  mailLink,
  missingHoefe,
} from '@/features/hof-dashboard/utils/hof-grid';

const form = (id: string, daysLeft?: number): HofOverviewForm => ({
  id,
  title: id,
  area: 'program',
  deadline: daysLeft === undefined ? undefined : '2027-01-31T12:00:00.000Z',
  daysLeft,
  closed: false,
});

const hof = (
  name: string,
  forms: Record<string, HofGridState>,
  more: Partial<HofOverviewRow> = {},
): HofOverviewRow => ({
  id: name,
  name,
  areas: {},
  forms,
  contacts: [],
  excluded: false,
  files: 0,
  ...more,
});

const USTER = hof('Cevi Uster', { plan: 'accepted', stand: 'waiting' });
const ZUERI = hof('Züri 11', { plan: 'waiting' });
const BERN = hof('Bern', { plan: 'missing', stand: 'accepted' });
const TEST_HOF = hof('A Test', {}, { excluded: true });
const HOEFE = [USTER, ZUERI, BERN, TEST_HOF];

describe('the Höfe of the grid', () => {
  it('lists those who owe the chosen form first, then by name, and test Höfe last', () => {
    expect(gridRows(HOEFE, 'plan', '')).toEqual([BERN, ZUERI, USTER, TEST_HOF]);
    // a form a Hof has no mark for is one it has not handed in
    expect(gridRows(HOEFE, 'stand', '')).toEqual([ZUERI, USTER, BERN, TEST_HOF]);
  });

  it('finds a name without its accents', () => {
    expect(gridRows(HOEFE, 'plan', ' zuri ')).toEqual([ZUERI]);
  });

  it('counts without the test Höfe', () => {
    expect(missingHoefe(HOEFE, 'stand')).toEqual([ZUERI]);
    expect(handedInCount(HOEFE, 'plan')).toBe(2);
  });
});

describe('formToStartWith', () => {
  it('is the form due next that a Hof still owes', () => {
    const forms = [form('late', 30), form('passed', -3), form('next', 0), form('open')];
    expect(formToStartWith(forms, HOEFE)?.id).toBe('next');
    const handedIn = HOEFE.map((row) => ({ ...row, forms: { next: 'waiting' as const } }));
    expect(formToStartWith(forms, handedIn)?.id).toBe('late');
  });

  it('is the one due last once every deadline passed, or the first without any', () => {
    expect(formToStartWith([form('a', -30), form('b', -3)], HOEFE)?.id).toBe('b');
    expect(formToStartWith([form('a'), form('b')], HOEFE)?.id).toBe('a');
    expect(formToStartWith([], HOEFE)).toBeUndefined();
  });
});

describe('writing to the Höfe', () => {
  it('writes to each address once, and shows none to the others', () => {
    const addresses = addressesOf([
      hof('a', {}, { contacts: ['anna@example.com', 'bau@example.com'] }),
      hof('b', {}, { contacts: ['Anna@example.com'] }),
    ]);
    expect(addresses).toHaveLength(2);
    expect(mailLink(addresses)).toBe('mailto:?bcc=Anna%40example.com,bau%40example.com');
  });

  it('offers no link a mail program would cut off, nor one to nobody', () => {
    const many = Array.from({ length: 100 }, (_, index) => `person${index}@example.com`);
    expect(mailLink(many)).toBeUndefined();
    expect(mailLink([])).toBeUndefined();
  });
});
