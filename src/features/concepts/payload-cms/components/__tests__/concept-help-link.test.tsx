import ConceptHelpLink from '@/features/concepts/payload-cms/components/concept-help-link';
import { createInMemoryPayload } from '@/features/concepts/test-support/in-memory-payload';
import { Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { ServerProps } from 'payload';
import type React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const FULL_ADMIN = 1;
const EMERGENCY_CENTER = 2;
const LVZ = 3;

const mockEnvironment = {
  FEATURE_ENABLE_CONCEPT_PAGES: true,
  CEVIDB_GROUP_FULL_ADMIN: [1],
  CEVIDB_GROUP_EMERGENCY_CENTER: [2],
  CEVIDB_GROUP_LVZ: [3],
};
jest.mock('@/config/environment-variables', () => ({
  get environmentVariables(): unknown {
    return mockEnvironment;
  },
}));
jest.mock('@payloadcms/ui', () => ({
  Button: ({
    children,
    url,
    newTab,
    'aria-label': ariaLabel,
  }: {
    children: React.ReactNode;
    url: string;
    newTab?: boolean;
    'aria-label'?: string;
  }): React.ReactElement => (
    <a href={url} target={newTab === true ? '_blank' : undefined} aria-label={ariaLabel}>
      {children}
    </a>
  ),
}));

const store = createInMemoryPayload();

const addPage = (
  slug: string,
  topics: { key: string; markdown: string; archived?: boolean }[],
  overrides: Record<string, unknown> = {},
): void => {
  store.add('concept-pages', { slug, topics, audience: [], _status: 'published', ...overrides });
};

const showHeader = async (
  path: string,
  { group = FULL_ADMIN, language = 'de' }: { group?: number; language?: string } = {},
): Promise<string> =>
  renderToStaticMarkup(
    await ConceptHelpLink({
      i18n: { language },
      params: { segments: path.split('/') },
      payload: store.payload,
      user: { groups: [{ id: group }] },
    } as unknown as ServerProps),
  );

const CARDS = { key: 'anleitung', markdown: '## Karten schreiben\n\nSo geht es.' };
const CENTER = { key: 'zentrale', markdown: '## In der Zentrale\n\nSo geht es.' };
const ALARMS = { key: 'alarme', markdown: '## Alarme lesen\n\nSo geht es.' };

beforeEach(() => {
  store.clear();
  mockEnvironment.FEATURE_ENABLE_CONCEPT_PAGES = true;
});

describe('the button to the topic that explains an admin page', () => {
  it.each(['collections/emergency-cards', 'collections/emergency-cards/64a0/versions'])(
    'opens the topic in a new tab from %s',
    async (path) => {
      addPage('sicherheit', [CENTER, CARDS]);
      const header = await showHeader(path);
      expect(header).toContain('href="/konzepte/sicherheit#thema-anleitung"');
      expect(header).toContain('target="_blank"');
      expect(header).toContain('>Anleitung und Info</a>');
      expect(header).toContain('aria-label="Anleitung und Info: Karten schreiben"');
    },
  );

  it('is there on a page of our own', async () => {
    addPage('story', [{ key: 'schreiben', markdown: '## Schreiben\n\nSo geht es.' }]);
    const header = await showHeader('story-board');
    expect(header).toContain('href="/konzepte/story#thema-schreiben"');
  });

  it('speaks the language of the admin panel', async () => {
    addPage('sicherheit', [CARDS]);
    const header = await showHeader('collections/emergency-cards', { language: 'fr' });
    expect(header).toContain('>Guide et infos</a>');
  });

  it('takes the next topic when the first is on a page the user may not read', async () => {
    addPage('sicherheit', [CENTER], { audience: [Roles.EmergencyCenter] });
    addPage('lvz', [ALARMS], { audience: [Roles.LVZ] });
    const header = await showHeader('globals/alert-management', { group: LVZ });
    expect(header).toContain('href="/konzepte/lvz#thema-alarme"');
  });

  it('keeps to the first topic for somebody who may read both', async () => {
    addPage('sicherheit', [CENTER], { audience: [Roles.EmergencyCenter] });
    addPage('lvz', [ALARMS], { audience: [Roles.EmergencyCenter, Roles.LVZ] });
    const header = await showHeader('globals/alert-management', { group: EMERGENCY_CENTER });
    expect(header).toContain('href="/konzepte/sicherheit#thema-zentrale"');
  });

  it('is missing for somebody the page is not for', async () => {
    addPage('sicherheit', [CARDS], { audience: [Roles.EmergencyCenter] });
    expect(await showHeader('collections/emergency-cards', { group: LVZ })).toBe('');
  });

  it.each([
    ['archived', [{ ...CARDS, archived: true }]],
    ['gone', [CENTER]],
    ['only a task', [{ ...CARDS, markdown: '## Karten\n\n:::aufgabe{#a}\nPrüfen\n:::' }]],
  ])('is missing when the topic is %s', async (_state, topics) => {
    addPage('sicherheit', topics);
    expect(await showHeader('collections/emergency-cards')).toBe('');
  });

  it('is missing while the page is a draft', async () => {
    addPage('sicherheit', [CARDS], { _status: 'draft' });
    expect(await showHeader('collections/emergency-cards')).toBe('');
  });

  it('is missing where the concept pages are switched off', async () => {
    mockEnvironment.FEATURE_ENABLE_CONCEPT_PAGES = false;
    addPage('sicherheit', [CARDS]);
    expect(await showHeader('collections/emergency-cards')).toBe('');
  });

  it.each(['collections/users', ''])(
    'asks for nothing on «%s», which no topic explains',
    async (path) => {
      const find = jest.spyOn(store.payload, 'find');
      expect(await showHeader(path)).toBe('');
      expect(find).not.toHaveBeenCalled();
      find.mockRestore();
    },
  );
});
