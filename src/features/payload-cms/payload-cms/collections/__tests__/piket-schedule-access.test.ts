jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_EMERGENCY_CENTER: [113],
    CEVIDB_GROUP_LVZ: [111],
    CEVIDB_GROUP_SAFETY_TEAM: [110],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));

import { PiketScheduleCollection } from '@/features/payload-cms/payload-cms/collections/piket-schedule-collection';
import type { Access, PayloadRequest, SelectField, TypedUser } from 'payload';

const FULL_ADMIN = 541;
const WEB_CORE_TEAM = 105;
const EMERGENCY_CENTER = 113;
const LVZ = 111;
const SAFETY_TEAM = 110;

const userIn = (...groupIds: number[]): TypedUser =>
  ({ id: 'u1', groups: groupIds.map((id) => ({ id })) }) as unknown as TypedUser;

const ask = (operation: 'read' | 'create' | 'update' | 'delete', ...groupIds: number[]): unknown =>
  (PiketScheduleCollection.access?.[operation] as Access)({
    req: { user: userIn(...groupIds) } as PayloadRequest,
  });

const kindField = PiketScheduleCollection.fields.find(
  (field): field is SelectField => 'name' in field && field.name === 'chatTypes',
);
const defaultKind = (...groupIds: number[]): unknown =>
  (kindField?.defaultValue as (args: { user: TypedUser }) => unknown)({
    user: userIn(...groupIds),
  });
const mayPickKind = (...groupIds: number[]): unknown =>
  kindField?.access?.create?.({ req: { user: userIn(...groupIds) } as PayloadRequest });

const only = (kind: string, other: string): object => ({
  and: [{ chatTypes: { in: [kind] } }, { chatTypes: { not_in: [other] } }],
});

describe('the piket schedule', () => {
  it('is a duty: a full admin plans a piket through the group of its team', () => {
    for (const operation of ['read', 'create', 'update', 'delete'] as const) {
      expect(ask(operation, FULL_ADMIN)).toBe(false);
      expect(ask(operation, FULL_ADMIN, LVZ, EMERGENCY_CENTER)).toBe(true);
    }
    expect(mayPickKind(FULL_ADMIN, LVZ, EMERGENCY_CENTER)).toBe(true);
    expect(defaultKind(FULL_ADMIN, LVZ, EMERGENCY_CENTER)).toBeUndefined();
  });

  it('lets the Einsatzzentrale see and plan the emergency piket alone', () => {
    expect(ask('read', EMERGENCY_CENTER)).toEqual({ chatTypes: { in: ['EMERGENCY'] } });
    expect(ask('create', EMERGENCY_CENTER)).toBe(true);
    expect(ask('update', EMERGENCY_CENTER)).toEqual(only('EMERGENCY', 'FORUM'));
    expect(ask('delete', EMERGENCY_CENTER)).toEqual(only('EMERGENCY', 'FORUM'));
    expect(mayPickKind(EMERGENCY_CENTER)).toBe(false);
    expect(defaultKind(EMERGENCY_CENTER)).toEqual(['EMERGENCY']);
  });

  it('lets the LVZ see every piket and plan that of the forum', () => {
    expect(ask('read', LVZ)).toBe(true);
    expect(ask('create', LVZ)).toBe(true);
    expect(ask('update', LVZ)).toEqual(only('FORUM', 'EMERGENCY'));
    expect(ask('delete', LVZ)).toEqual(only('FORUM', 'EMERGENCY'));
    expect(mayPickKind(LVZ)).toBe(false);
    expect(defaultKind(LVZ)).toEqual(['FORUM']);
  });

  it('lets somebody in both teams plan both', () => {
    expect(ask('update', LVZ, EMERGENCY_CENTER)).toBe(true);
    expect(mayPickKind(LVZ, EMERGENCY_CENTER)).toBe(true);
  });

  it('is closed to everyone else, the web core team and the Ressort Sicherheit included', () => {
    for (const groupId of [WEB_CORE_TEAM, SAFETY_TEAM, 4242]) {
      for (const operation of ['read', 'create', 'update', 'delete'] as const) {
        expect(ask(operation, groupId)).toBe(false);
      }
    }
  });
});
