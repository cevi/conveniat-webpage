/**
 * @jest-environment node
 */

jest.mock('@/features/payload-cms/payload-cms/endpoints/entry-move', () => ({
  entryMoveEndpoints: [],
}));
jest.mock('@/features/payload-cms/payload-cms/endpoints/entry-cancellation', () => ({
  entryCancellationEndpoints: [],
}));
jest.mock('@/features/payload-cms/payload-cms/endpoints/entry-confirmation', () => ({
  entryConfirmationEndpoints: [],
}));
jest.mock('@/features/payload-cms/payload-cms/hooks/refuse-deleting-entry-with-people', () => ({}));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));

const hasAdminOrWebAccess = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  hasAdminOrWebAccess: (arguments_: unknown): unknown => hasAdminOrWebAccess(arguments_),
  getUserGroups: (user: { groups?: { id: number }[] } | null): { id: number }[] =>
    user?.groups ?? [],
}));
jest.mock('@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change', () => ({
  flushPageCacheOnChange: jest.fn(),
}));
jest.mock('@/features/payload-cms/payload-cms/utils/sync-organisers', () => ({
  syncOrganisers: jest.fn(),
}));
jest.mock('@/features/payload-cms/payload-cms/utils/link-field-logic', () => ({
  patchRichTextLinkHook: {},
}));
jest.mock('@/features/payload-cms/payload-cms/collections/camp-map-collection', () => ({
  mapAnnotationDescriptionLexicalEditorSettings: {},
}));
jest.mock('@/features/payload-cms/payload-cms/plugins/lexical-editor', () => ({
  minimalEditorFeatures: [],
}));
jest.mock('@payloadcms/richtext-lexical', () => ({
  BlocksFeature: jest.fn(),
  defaultEditorLexicalConfig: {},
  HeadingFeature: jest.fn(),
  lexicalEditor: jest.fn(),
}));
jest.mock('@/features/payload-cms/payload-cms/endpoints/course-organiser-export', () => ({}));
jest.mock('@/features/payload-cms/payload-cms/endpoints/course-participants-export', () => ({}));
jest.mock('@/features/payload-cms/payload-cms/endpoints/course-participants-manager', () => ({}));

import { setAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  LEADER_NOTES_CONTEXT,
  hideLeaderNotes,
} from '@/features/payload-cms/payload-cms/collections/camp-schedule-entry-collection';

const notes = { safety: 'Gutes Schuhwerk.' };
const block = { id: 'entry-1', title: 'Kennenlernspiel', leaders: notes };

/** Runs the hook the way Payload does for one block it is about to hand out. */
const read = (request: { user: unknown; context: Record<string, unknown> }): unknown =>
  (hideLeaderNotes({ doc: block, req: request } as never) as { leaders?: unknown }).leaders;

describe('leader notes of a Lager-Programmblock', () => {
  beforeEach(() => hasAdminOrWebAccess.mockReturnValue(false));

  it('are left out of a read by the app, which has no user on the request', () => {
    expect(read({ user: null, context: {} })).toBeUndefined();
  });

  it('are left out for a logged-in participant reading over REST', () => {
    expect(read({ user: { id: 'participant' }, context: {} })).toBeUndefined();
  });

  it('reach the query that has checked the viewer', () => {
    expect(read({ user: null, context: { [LEADER_NOTES_CONTEXT]: true } })).toEqual(notes);
  });

  it('reach an editor in the admin panel, or saving there would empty them', () => {
    hasAdminOrWebAccess.mockReturnValue(true);

    expect(read({ user: { id: 'editor' }, context: {} })).toEqual(notes);
  });

  it('reach whoever was given the right to edit the blocks, and nobody who may only view them', () => {
    const user = { id: 'editor', groups: [{ id: 4800 }] };
    const entry = 'collections/camp-schedule-entry';

    setAccessGrants([{ kind: 'entry', groupId: 4800, entry, level: 'edit' }]);
    expect(read({ user, context: {} })).toEqual(notes);
    setAccessGrants([{ kind: 'entry', groupId: 4800, entry, level: 'view' }]);
    expect(read({ user, context: {} })).toBeUndefined();
    setAccessGrants([]);
  });
});

describe('who confirmed a Lager-Programmblock', () => {
  const confirmed = { ...block, confirmationStatus: 'confirmed', confirmedBy: 'luchs' };
  const readBy = (user: unknown): Record<string, unknown> =>
    hideLeaderNotes({ doc: confirmed, req: { user, context: {} } } as never) as Record<
      string,
      unknown
    >;

  it('stays out of the app, which still learns that the block is confirmed', () => {
    hasAdminOrWebAccess.mockReturnValue(false);
    expect(readBy(null)).not.toHaveProperty('confirmedBy');
    expect(readBy(null)).toHaveProperty('confirmationStatus', 'confirmed');
  });

  it('reaches the editors of the blocks', () => {
    hasAdminOrWebAccess.mockReturnValue(true);
    expect(readBy({ id: 'editor' })).toHaveProperty('confirmedBy', 'luchs');
  });
});

const flagOf = (leaders: unknown): unknown =>
  (
    hideLeaderNotes({
      doc: { ...block, leaders },
      req: { user: null, context: {} },
    } as never) as { hasLeaderSection?: unknown }
  ).hasLeaderSection;

describe('whether a Lager-Programmblock has a part for Leitende', () => {
  beforeEach(() => hasAdminOrWebAccess.mockReturnValue(false));

  it('is told to everybody, without the part itself', () => {
    expect(flagOf(notes)).toBe(true);
    expect(flagOf({ materials: [{ item: 'Seil' }] })).toBe(true);
  });

  it('is no for a block whose part is empty or only blank', () => {
    expect(flagOf({ materials: [], attachments: [], safety: '  ' })).toBe(false);
    expect(flagOf(null)).toBe(false);
  });

  it('is left out of a read that did not select the part', () => {
    const publicPart = hideLeaderNotes({
      doc: { id: 'entry-1', title: 'Kennenlernspiel' },
      req: { user: null, context: {} },
    } as never) as Record<string, unknown>;
    expect('hasLeaderSection' in publicPart).toBe(false);
  });
});
