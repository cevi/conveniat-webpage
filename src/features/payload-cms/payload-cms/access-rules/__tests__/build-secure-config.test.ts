jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    BILLING_ADMIN_GROUP_ID: [900],
    CEVIDB_GROUP_MATERIAL_TEAM: [108],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [109],
  },
}));
// `buildConfig` and the plugin are not under test, and both pull in ESM-only packages
jest.mock('payload', () => ({ buildConfig: jest.fn() }));
jest.mock('@/features/payload-cms/payload-cms/plugins/strip-control-characters-plugin', () => ({
  stripControlCharactersPlugin: jest.fn(),
}));

import {
  applyDefaultAccess,
  keepDraftsToEditors,
  requireCollectionFileMatch,
  restrictInternalEntities,
} from '@/features/payload-cms/payload-cms/access-rules/build-secure-config';
import { hasAdminOrWebAccess } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { Access, GlobalConfig, PayloadRequest, Where } from 'payload';

type Rules = Record<string, Access>;

const requestFor = (...groupIds: number[]): PayloadRequest =>
  ({ user: { id: 'u1', groups: groupIds.map((id) => ({ id })) } }) as unknown as PayloadRequest;

/** A camp participant: logged in through Cevi.DB, in no group that holds a role. */
const participant = requestFor(4242);
const fullAdmin = requestFor(541);
const billingTeam = requestFor(900);

const allows = (rules: Rules, operation: string, request: PayloadRequest): boolean =>
  rules[operation]?.({ req: request }) === true;

/** What Payload fills an undeclared operation with. */
const anyUser: Access = ({ req }) => Boolean(req.user);

const openToAnyUser = (): Rules => ({
  read: anyUser,
  create: anyUser,
  update: anyUser,
  delete: anyUser,
});

describe('applyDefaultAccess', () => {
  it('closes every operation a collection leaves out to a participant', () => {
    // what a plugin adds: some operations declared, the rest left to Payload
    const collection = { access: { read: () => true, create: () => false } as Rules };
    applyDefaultAccess({ collections: [collection] });

    for (const operation of ['update', 'delete', 'readVersions', 'unlock']) {
      expect(allows(collection.access, operation, participant)).toBe(false);
      expect(allows(collection.access, operation, fullAdmin)).toBe(true);
    }
  });

  it('leaves a declared operation as it was declared', () => {
    const collection = { access: { read: () => true, create: () => false } as Rules };
    applyDefaultAccess({ collections: [collection] });

    expect(allows(collection.access, 'read', participant)).toBe(true);
    expect(allows(collection.access, 'create', fullAdmin)).toBe(false);
  });

  it('closes a global without any rule to a participant', () => {
    const global = { access: {} as Rules };
    applyDefaultAccess({ globals: [global] });

    for (const operation of ['read', 'update', 'readVersions']) {
      expect(allows(global.access, operation, participant)).toBe(false);
      expect(allows(global.access, operation, fullAdmin)).toBe(true);
    }
  });
});

/** The entities Payload adds by itself, the way it leaves them. */
const build = (): {
  collections: { slug: string; access: Rules }[];
  globals: { slug: string; access: Rules }[];
} => ({
  collections: [
    { slug: 'payload-locked-documents', access: openToAnyUser() },
    { slug: 'payload-folders', access: openToAnyUser() },
    { slug: 'payload-preferences', access: openToAnyUser() },
  ],
  globals: [{ slug: 'payload-jobs-stats', access: openToAnyUser() }],
});

describe('restrictInternalEntities', () => {
  it('keeps participants out of the locks, the folders and the job statistics', () => {
    const config = build();
    restrictInternalEntities(config);

    for (const entity of [config.collections[0], config.collections[1], config.globals[0]]) {
      for (const operation of ['read', 'update']) {
        expect(allows(entity?.access ?? {}, operation, participant)).toBe(false);
      }
    }
  });

  it('lets whoever works in the admin panel lock the document they edit', () => {
    const config = build();
    restrictInternalEntities(config);
    const locks = config.collections[0]?.access ?? {};

    expect(allows(locks, 'create', billingTeam)).toBe(true);
    expect(allows(locks, 'delete', fullAdmin)).toBe(true);
  });

  it('closes the job statistics to everyone, the admins included', () => {
    const config = build();
    restrictInternalEntities(config);

    expect(allows(config.globals[0]?.access ?? {}, 'update', fullAdmin)).toBe(false);
  });

  it('leaves a collection it does not name alone', () => {
    const config = build();
    restrictInternalEntities(config);

    expect(allows(config.collections[2]?.access ?? {}, 'read', participant)).toBe(true);
  });
});

/** A draft-enabled global everybody may read, like the header or the app landing page. */
const publicGlobalWithDrafts = (): Pick<GlobalConfig, 'access' | 'hooks' | 'versions'> => {
  const global: Pick<GlobalConfig, 'access' | 'hooks' | 'versions'> = {
    access: { read: () => true },
    versions: { drafts: true },
  };
  applyDefaultAccess({ globals: [global] });
  keepDraftsToEditors({ globals: [global] });
  return global;
};

/** Runs a draft read through the global's hooks, the way Payload does; true if it stays one. */
const readsDraft = async (
  global: Pick<GlobalConfig, 'access' | 'hooks'>,
  request: PayloadRequest,
  overrideAccess = false,
): Promise<boolean> => {
  let readArguments: unknown = { draft: true };
  for (const hook of global.hooks?.beforeOperation ?? []) {
    const changed: unknown = await hook({
      args: readArguments,
      context: {},
      global: global as never,
      operation: 'read',
      overrideAccess,
      req: request,
    });
    readArguments = changed ?? readArguments;
  }
  return (readArguments as { draft?: boolean }).draft === true;
};

describe('keepDraftsToEditors', () => {
  it('gives a participant asking for the draft the published state', async () => {
    expect(await readsDraft(publicGlobalWithDrafts(), participant)).toBe(false);
  });

  it('gives whoever may edit the global the draft', async () => {
    expect(await readsDraft(publicGlobalWithDrafts(), fullAdmin)).toBe(true);
  });

  it('leaves the local API with overridden access alone', async () => {
    expect(await readsDraft(publicGlobalWithDrafts(), participant, true)).toBe(true);
  });

  it('counts a narrowed update as permission', async () => {
    const global = publicGlobalWithDrafts();
    global.access = { ...global.access, update: (): Where => ({ id: { equals: 'p1' } }) };

    expect(await readsDraft(global, participant)).toBe(true);
  });

  it('adds nothing to a global without drafts', () => {
    const global: Pick<GlobalConfig, 'hooks' | 'versions'> = { versions: { drafts: false } };
    keepDraftsToEditors({ globals: [global] });

    expect(global.hooks?.beforeOperation).toBeUndefined();
  });
});

/** What the `read` rule of an upload collection answers once files have to match a document. */
const readAnswer = async (
  read: Access,
  { file, request = participant }: { file: boolean; request?: PayloadRequest },
): Promise<unknown> => {
  const collection = { access: { read } as Rules, upload: true };
  requireCollectionFileMatch({ collections: [collection] });
  return await collection.access['read']?.({ req: request, isReadingStaticFile: file });
};

const everyone = (): boolean => true;

describe('requireCollectionFileMatch', () => {
  const own: Where = { uploaded_by: { equals: 'u1' } };
  const editorsAllOthersOwn: Access = ({ req }) => {
    if (hasAdminOrWebAccess({ req })) return true;
    return req.user === null ? false : own;
  };
  const anonymous = { user: null } as unknown as PayloadRequest;

  it.each<[string, Access]>([
    ['a sync', everyone],
    ['an async', (): Promise<boolean> => Promise.resolve(true)],
  ])('has a file looked up in its collection under %s rule open to everyone', async (_, read) => {
    expect(await readAnswer(read, { file: true })).toEqual({});
    expect(await readAnswer(read, { file: false })).toBe(true);
  });

  it.each<[string, Access, unknown]>([
    ['a refusal', (): boolean => false, false],
    ['an async refusal', (): Promise<boolean> => Promise.resolve(false), false],
    ['a narrowed read', (): Where => own, own],
    ['an async narrowed read', (): Promise<Where> => Promise.resolve(own), own],
  ])('leaves %s as it is for a file', async (_, read, expected) => {
    expect(await readAnswer(read, { file: true })).toEqual(expected);
  });

  it('narrows only the readers who may read everything', async () => {
    const rule = editorsAllOthersOwn;

    expect(await readAnswer(rule, { file: true, request: fullAdmin })).toEqual({});
    expect(await readAnswer(rule, { file: true, request: participant })).toEqual(own);
    expect(await readAnswer(rule, { file: true, request: anonymous })).toBe(false);
  });

  it('answers any other read synchronously, as the rule did', () => {
    const collection = { access: { read: everyone } as Rules, upload: true };
    requireCollectionFileMatch({ collections: [collection] });

    expect(allows(collection.access, 'read', participant)).toBe(true);
  });

  it('does not touch a collection without uploads', () => {
    const plain = { access: { read: everyone } };
    const disabled = { access: { read: everyone }, upload: false as unknown as true };
    requireCollectionFileMatch({ collections: [plain, disabled] });

    expect(plain.access.read).toBe(everyone);
    expect(disabled.access.read).toBe(everyone);
  });
});
