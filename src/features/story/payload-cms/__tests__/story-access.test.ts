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
  },
}));
// nobody here leads: a Leitende/r reads the pictures that have appeared, see story-images-access
jest.mock('@/features/payload-cms/payload-cms/utils/is-leader', () => ({
  isLeader: (): Promise<boolean> => Promise.resolve(false),
}));
jest.mock('payload', () => ({ restoreVersionOperation: jest.fn() }));

import { StoryChallengesCollection } from '@/features/story/payload-cms/story-challenges-collection';
import { StoryEventsCollection } from '@/features/story/payload-cms/story-events-collection';
import { StoryFiguresCollection } from '@/features/story/payload-cms/story-figures-collection';
import { StoryImagesCollection } from '@/features/story/payload-cms/story-images-collection';
import type { Access, CollectionConfig, TypedUser } from 'payload';

const FULL_ADMIN = 541;
const WEB_CORE_TEAM = 105;
const TRANSLATION_TEAM = 106;
const PROGRAM_TEAM = 107;
const PARTICIPANT = 4242;

const collections = [
  StoryEventsCollection,
  StoryFiguresCollection,
  StoryChallengesCollection,
  StoryImagesCollection,
].map((collection) => ({ slug: collection.slug, collection }));

const userIn = (groupIds: number[]): TypedUser =>
  ({ id: 'u1', groups: groupIds.map((id) => ({ id })) }) as unknown as TypedUser;

const OPERATIONS = ['read', 'update', 'create', 'delete'] as const;

const argumentsFor = (groupIds: number[]): Parameters<Access>[0] =>
  ({ req: { user: userIn(groupIds), payload: {} } }) as unknown as Parameters<Access>[0];

/** What the groups may do with a collection without any restriction. */
const allowed = async (collection: CollectionConfig, groupIds: number[]): Promise<string[]> => {
  const args = argumentsFor(groupIds);
  const answers = await Promise.all(
    OPERATIONS.map(async (operation) => (await collection.access?.[operation]?.(args)) === true),
  );
  return OPERATIONS.filter((_operation, index) => answers[index] === true);
};

const isListed = (collection: CollectionConfig, groupIds: number[]): boolean => {
  const hidden = collection.admin?.hidden;
  return typeof hidden === 'function' ? !hidden({ user: userIn(groupIds) }) : hidden !== true;
};

describe.each(collections)('who works on $slug in the admin panel', ({ collection }) => {
  it.each([
    { who: 'the full admins', groups: [FULL_ADMIN] },
    { who: 'the program team', groups: [PROGRAM_TEAM] },
    {
      who: 'somebody in the web core team and the program team',
      groups: [WEB_CORE_TEAM, PROGRAM_TEAM],
    },
  ])('lets $who do everything', async ({ groups }) => {
    await expect(allowed(collection, groups)).resolves.toEqual([...OPERATIONS]);
    expect(isListed(collection, groups)).toBe(true);
  });

  it('lets the translation team read and change, but not create or delete', async () => {
    await expect(allowed(collection, [TRANSLATION_TEAM])).resolves.toEqual(['read', 'update']);
    expect(isListed(collection, [TRANSLATION_TEAM])).toBe(true);
  });

  it.each([
    { who: 'the web core team', groups: [WEB_CORE_TEAM] },
    { who: 'a participant', groups: [PARTICIPANT] },
  ])('refuses $who everything and does not list it', async ({ groups }) => {
    await expect(allowed(collection, groups)).resolves.toEqual([]);
    expect(isListed(collection, groups)).toBe(false);
  });
});

const entryCollections = collections.filter(({ slug }) => slug !== 'story-images');

describe.each(entryCollections)('who reads the drafts and versions of $slug', ({ collection }) => {
  it.each([
    { who: 'the full admins', groups: [FULL_ADMIN], reads: true },
    { who: 'the program team', groups: [PROGRAM_TEAM], reads: true },
    { who: 'the translation team', groups: [TRANSLATION_TEAM], reads: true },
    { who: 'the web core team', groups: [WEB_CORE_TEAM], reads: false },
    { who: 'a participant', groups: [PARTICIPANT], reads: false },
  ])('$who: $reads', async ({ groups, reads }) => {
    const answer = await collection.access?.readVersions?.(argumentsFor(groups));
    expect(answer === true).toBe(reads);
  });
});
