jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [],
    CEVIDB_GROUP_LOGISTICS_TEAM: [],
    CEVIDB_GROUP_LVZ: [],
    BILLING_ADMIN_GROUP_ID: [900],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));
jest.mock('payload', () => ({
  // what Payload's proxy does, for a plain request: the copy has a `user` of its own
  isolateObjectProperty: (request: object): object => ({ ...request }),
}));

import {
  parseAccessGrant,
  setAccessGrants,
  toRoleTarget,
} from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { applyAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/apply-access-grants';
import {
  canOpenAdminPanel,
  GRANTABLE_ROLES,
  hasAdminOrWebAccess,
  isFullAdmin,
  Roles,
  shouldHideInAdminPanel,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import type { Access, CollectionConfig, GlobalConfig, PayloadRequest } from 'payload';

const GROUP = 4087;

const requestFor = (...groupIds: number[]): PayloadRequest =>
  ({
    user: { id: 'u1', groups: groupIds.map((id) => ({ id })) },
    context: {},
  }) as unknown as PayloadRequest;

const member = requestFor(GROUP);

const collection = (slug: string, overrides: Partial<CollectionConfig> = {}): CollectionConfig => ({
  slug,
  fields: [],
  admin: { hidden: shouldHideInAdminPanel },
  access: {
    read: hasAdminOrWebAccess,
    readVersions: hasAdminOrWebAccess,
    create: hasAdminOrWebAccess,
    update: hasAdminOrWebAccess,
    delete: hasAdminOrWebAccess,
  },
  ...overrides,
});

const secured = (config: CollectionConfig): CollectionConfig => {
  applyAccessGrants({ collections: [config] });
  return config;
};

const ask = async (
  config: Pick<CollectionConfig | GlobalConfig, 'access'>,
  operation: string,
  request: PayloadRequest,
): Promise<unknown> =>
  await (config.access as Record<string, Access> | undefined)?.[operation]?.({ req: request });

const allowed = async (config: CollectionConfig, request = member): Promise<string[]> => {
  const operations = ['read', 'readVersions', 'update', 'create', 'delete'];
  const answers = await Promise.all(operations.map((operation) => ask(config, operation, request)));
  return operations.filter((_, index) => answers[index] === true);
};

const give = (entry: string, level: AccessLevel): void =>
  setAccessGrants([{ kind: 'entry', groupId: GROUP, entry, level }]);

afterEach(() => setAccessGrants([]));

describe('a right on a single entry', () => {
  it.each<[AccessLevel, string[]]>([
    ['view', ['read', 'readVersions']],
    ['edit', ['read', 'readVersions', 'update']],
    ['manage', ['read', 'readVersions', 'update', 'create', 'delete']],
  ])('opens the operations of "%s" and no more', async (level, operations) => {
    const map = secured(collection('map'));
    expect(await allowed(map)).toEqual([]);
    give('collections/map', level);
    expect(await allowed(map)).toEqual(operations);
  });

  it('opens no other entry and helps no other group', async () => {
    give('collections/map', 'manage');
    expect(await allowed(secured(collection('users')))).toEqual([]);
    expect(await allowed(secured(collection('map')), requestFor(1))).toEqual([]);
    expect(
      await allowed(secured(collection('map')), { user: null } as unknown as PayloadRequest),
    ).toEqual([]);
  });

  it('ends when it is taken away', async () => {
    const map = secured(collection('map'));
    give('collections/map', 'manage');
    setAccessGrants([]);
    expect(await allowed(map)).toEqual([]);
  });

  it('takes nothing from a role', async () => {
    give('collections/map', 'view');
    expect(await allowed(secured(collection('map')), requestFor(105, GROUP))).toHaveLength(5);
  });

  it('does not open what no role opens', async () => {
    const users = secured(
      collection('users', {
        access: { read: hasAdminOrWebAccess, create: () => false, delete: () => false },
      }),
    );
    give('collections/users', 'manage');
    expect(await allowed(users)).toEqual(['read']);
  });

  it('adds to the documents a rule already narrows somebody to', async () => {
    const own = { id: { equals: 'u1' } };
    const published = { status: { equals: 'published' } };
    const pages = secured(
      collection('pages', {
        access: { read: ({ req }) => (hasAdminOrWebAccess({ req }) ? published : own) },
      }),
    );
    expect(await ask(pages, 'read', member)).toEqual(own);
    give('collections/pages', 'view');
    expect(await ask(pages, 'read', member)).toEqual({ or: [own, published] });
  });

  it('works on a setting', async () => {
    const footer: GlobalConfig = {
      slug: 'footer',
      fields: [],
      access: { read: () => true, update: hasAdminOrWebAccess },
    };
    applyAccessGrants({ globals: [footer] });
    give('globals/footer', 'edit');
    expect(await ask(footer, 'update', member)).toBe(true);
  });

  it('never opens an entry that holds a credential or files of users, or is kept internal', async () => {
    for (const slug of ['payload-mcp-api-keys', 'outgoing-emails', 'exports', 'imports']) {
      const holder = secured(collection(slug));
      give(`collections/${slug}`, 'manage');
      expect(await allowed(holder)).toEqual([]);
    }

    const internal = secured(collection('access-grants', { admin: { hidden: true } }));
    give('collections/access-grants', 'manage');
    expect(await allowed(internal)).toEqual([]);
  });

  it('lists the entry in the sidebar and opens the admin panel', () => {
    const map = secured(collection('map'));
    const isHidden = (): unknown => {
      const hidden = map.admin?.hidden;
      return typeof hidden === 'function' ? hidden({ user: member.user as never }) : hidden;
    };
    expect(isHidden()).toBe(true);
    expect(canOpenAdminPanel({ req: member })).toBe(false);
    give('collections/map', 'view');
    expect(isHidden()).toBe(false);
    expect(canOpenAdminPanel({ req: member })).toBe(true);
    expect(canOpenAdminPanel({ req: requestFor(1) })).toBe(false);
  });
});

describe('a role given in the admin panel', () => {
  it('counts like one from the environment', () => {
    setAccessGrants([{ kind: 'role', groupId: GROUP, role: Roles.WebCoreTeam }]);
    expect(hasAdminOrWebAccess({ req: member })).toBe(true);
    expect(hasAdminOrWebAccess({ req: requestFor(105) })).toBe(true);
    expect(isFullAdmin({ req: member })).toBe(false);
  });

  it('is never the one of the full admins, even if it is stored', () => {
    setAccessGrants([{ kind: 'role', groupId: GROUP, role: Roles.FullAdmin }]);
    expect(isFullAdmin({ req: member })).toBe(false);
    expect(GRANTABLE_ROLES).not.toContain(Roles.FullAdmin);
  });
});

describe('parseAccessGrant', () => {
  it('reads a role and an entry, and drops an entry without a known level', () => {
    expect(parseAccessGrant({ groupId: 1, target: toRoleTarget('material-team') })).toEqual({
      kind: 'role',
      groupId: 1,
      role: 'material-team',
    });
    expect(parseAccessGrant({ groupId: 1, target: 'globals/footer', level: 'edit' })).toEqual({
      kind: 'entry',
      groupId: 1,
      entry: 'globals/footer',
      level: 'edit',
    });
    expect(
      parseAccessGrant({ groupId: 1, target: 'globals/footer', level: 'own' }),
    ).toBeUndefined();
  });
});
