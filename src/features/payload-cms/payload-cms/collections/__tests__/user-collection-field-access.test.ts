jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    CEVIDB_GROUP_HELPER_POOL: [112],
    CEVIDB_GROUP_EMERGENCY_CENTER: [113],
    CEVIDB_GROUP_LVZ: [114],
    CEVIDB_GROUP_SAFETY_TEAM: [115],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    BILLING_ADMIN_GROUP_ID: [900],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));
jest.mock('@/utils/auth-helpers', () => ({ getAuthenticateUsingCeviDB: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));

import { UserCollection } from '@/features/payload-cms/payload-cms/collections/user-collection';
import type { Access, Field, FieldAccess } from 'payload';

const FULL_ADMIN = 541;
const WEB_CORE_TEAM = 105;
const TRANSLATION_TEAM = 106;
const PROGRAM_TEAM = 107;
const HELPER_POOL = 112;
const EMERGENCY_CENTER = 113;
const LVZ = 114;
const SAFETY_TEAM = 115;
const BILLING = 900;

const NAMES = ['displayName', 'fullName', 'nickname'];

/** The fields that hold data, with those inside tabs and collapsibles. */
const dataFieldsOf = (fields: Field[]): (Field & { name: string })[] =>
  fields.flatMap((field) => {
    if (field.type === 'tabs') return field.tabs.flatMap((tab) => dataFieldsOf(tab.fields));
    if (field.type === 'collapsible') return dataFieldsOf(field.fields);
    return field.type === 'ui' || !('name' in field) ? [] : [field as Field & { name: string }];
  });

const fields = dataFieldsOf(UserCollection.fields);

const requestOf = (groupId: number): never =>
  ({ user: { id: 'me', groups: [{ id: groupId }] } }) as never;

/** What someone in a group reads of a user, or by which fields they may filter without an id. */
const readableFields = (groupId: number, id?: string): string[] =>
  fields
    .filter((field) => {
      const read = ('access' in field ? field.access.read : undefined) as FieldAccess | undefined;
      return read === undefined || read({ req: requestOf(groupId), id } as never) === true;
    })
    .map(({ name }) => name)
    .toSorted();

describe('what a role reads of another user', () => {
  it.each([
    ['translation team', TRANSLATION_TEAM, [...NAMES, 'funktionen']],
    ['program team', PROGRAM_TEAM, [...NAMES, 'funktionen']],
    ['web core team', WEB_CORE_TEAM, [...NAMES, 'funktionen', 'hoefe']],
    ['Helferpool', HELPER_POOL, [...NAMES, 'funktionen', 'hoefe', 'presentAtCamp']],
    ['Einsatzzentrale', EMERGENCY_CENTER, NAMES],
    ['LVZ', LVZ, NAMES],
    ['Ressort Sicherheit', SAFETY_TEAM, NAMES],
  ])('gives the %s these fields and no other', (_role, groupId, expected) => {
    expect(readableFields(groupId, 'someone')).toEqual(expected.toSorted());
    expect(readableFields(groupId)).toEqual(expected.toSorted());
  });

  it('gives the full admins every field', () => {
    expect(readableFields(FULL_ADMIN, 'someone')).toHaveLength(fields.length);
  });
});

it('shows everyone their own user in full', () => {
  for (const groupId of [BILLING, TRANSLATION_TEAM, HELPER_POOL]) {
    expect(readableFields(groupId, 'me')).toHaveLength(fields.length);
  }
});

it('searches the list by fields every reader of names may read', () => {
  // Payload refuses the whole search over one unreadable field
  for (const groupId of [TRANSLATION_TEAM, LVZ]) {
    expect(readableFields(groupId)).toEqual(
      expect.arrayContaining(UserCollection.admin?.listSearchableFields ?? []),
    );
  }
});

it('lets only the full admins change a user', () => {
  const update = UserCollection.access?.update as Access;
  expect(update({ req: requestOf(FULL_ADMIN) })).toBe(true);
  for (const groupId of [WEB_CORE_TEAM, TRANSLATION_TEAM, PROGRAM_TEAM, HELPER_POOL]) {
    expect(update({ req: requestOf(groupId) })).toBe(false);
  }
});

it('keeps every field from whoever was only given a right to edit users', () => {
  // these work their value out on every write, whatever was sent
  const computed = new Set(['displayName', 'adminPanelAccess', 'lastEditedByUser', 'presenceLogs']);
  const writable = fields.filter((field) => {
    const update = ('access' in field ? field.access.update : undefined) as FieldAccess | undefined;
    return update === undefined || update({ req: requestOf(TRANSLATION_TEAM) } as never) === true;
  });
  expect(writable.map(({ name }) => name).filter((name) => !computed.has(name))).toEqual([]);
});

it('reads a stored title that still holds the email as the name', async () => {
  const displayName = fields.find(({ name }) => name === 'displayName');
  const hook = displayName && 'hooks' in displayName ? displayName.hooks.afterRead?.[0] : null;
  const value = 'Anna Muster v/o Fuchs (anna@example.com)';
  const user = { id: 'u2', fullName: 'Anna Muster', nickname: 'Fuchs' };
  expect(await hook?.({ value, data: user } as never)).toBe('Anna Muster v/o Fuchs');

  // a picker selects the title alone
  const request = { payload: { findByID: jest.fn().mockResolvedValue(user) } };
  expect(await hook?.({ value, data: { id: 'u2' }, req: request } as never)).toBe(
    'Anna Muster v/o Fuchs',
  );
});

it('keeps the email out of the stored title', () => {
  const displayName = fields.find(({ name }) => name === 'displayName');
  const hook = displayName && 'hooks' in displayName ? displayName.hooks.beforeChange?.[0] : null;
  const siblingData = { fullName: 'Anna Muster', nickname: 'Fuchs', email: 'anna@example.com' };
  expect(hook?.({ siblingData } as never)).toBe('Anna Muster v/o Fuchs');
  expect(hook?.({ siblingData: { email: 'anna@example.com' } } as never)).toBe('Unnamed User');
});
