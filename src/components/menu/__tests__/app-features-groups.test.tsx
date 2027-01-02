/**
 * @jest-environment jsdom
 */

import { AppFeatures } from '@/components/menu/app-features';
import type { AppMenu } from '@/features/payload-cms/payload-types';
import { render } from '@testing-library/react';
import type React from 'react';

let mockFlags: Record<string, boolean>;
let mockMenu: Pick<AppMenu, 'groups'>;
let mockMayOpenLink: boolean;

jest.mock('next/cache', () => ({ io: async (): Promise<void> => {} }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.ch',
    FEATURE_ENABLE_MATERIAL_MANAGEMENT: true,
  },
}));
jest.mock('@/features/payload-cms/api/cached-globals', () => ({
  getAppFeatureFlagsCached: (): Promise<unknown> => Promise.resolve(mockFlags),
  getAppMenuCached: (): Promise<unknown> => Promise.resolve(mockMenu),
}));
jest.mock('@/features/payload-cms/payload-cms/utils/link-field-permissions', () => ({
  hasPermissionsForLinkField: (): Promise<boolean> => Promise.resolve(mockMayOpenLink),
}));
// these ask the server whether to show themselves; their own tests cover that
const mockShownItem = ({ text }: { text: string }): React.JSX.Element => (
  <a href="https://conveniat27.ch">{text}</a>
);
jest.mock('@/components/menu/story-menu-item', () => ({
  StoryMenuItem: (properties: { text: string }): React.JSX.Element => mockShownItem(properties),
}));
jest.mock('@/components/menu/wristbands-menu-item', () => ({
  WristbandsMenuItem: (properties: { text: string }): React.JSX.Element =>
    mockShownItem(properties),
}));
jest.mock('@/components/menu/einsatzzentrale-menu-item', () => ({
  EinsatzzentraleMenuItem: (properties: { text: string }): React.JSX.Element =>
    mockShownItem(properties),
}));

/** The menu from top to bottom: its headings marked with `#`, its links, and `[website]`. */
const outline = (container: HTMLElement): string[] =>
  [...container.querySelectorAll('h2, a, button')].map(({ tagName, textContent }) => {
    if (tagName === 'H2') return `# ${textContent}`;
    return tagName === 'BUTTON' ? `[${textContent}]` : textContent;
  });

const ownLink = (label: string, url: string): object => ({
  entry: 'link',
  label,
  icon: 'Heart',
  linkField: { type: 'custom', url },
});

const defaultMenu = [
  '# Lager',
  'Programm',
  'Karte',
  'Schichteinsätze',
  'Story',
  'Challenges',
  '# Austausch',
  'Chats',
  'Forum',
  'Bilder hochladen',
  'Foto-Wettbewerb',
  '# Hilfe',
  'Notfall',
  'Materialdepot',
  '# Mein Team',
  'Einsatzzentrale',
  'Armbänder',
  'Einstellungen',
];

beforeEach(() => {
  mockFlags = {};
  mockMenu = {};
  mockMayOpenLink = true;
});

describe('the groups of the app features in the menu', () => {
  it('are the default ones while the editors arranged none', async () => {
    const { container } = render(
      await AppFeatures({ locale: 'de', renderWebContent: (title) => <button>{title}</button> }),
    );
    expect(outline(container)).toEqual([...defaultMenu, '[Web Inhalte]']);
  });

  it('are the same in the column of the desktop, without the website beside it', async () => {
    mockMenu = { groups: [] };
    const { container } = render(await AppFeatures({ locale: 'de', variant: 'column' }));
    expect(outline(container)).toEqual(defaultMenu);
  });

  it('leave out what is switched off', async () => {
    mockFlags = {
      forumEnabled: false,
      helperShiftsEnabled: false,
      imageUploadEnabled: false,
      photoContestEnabled: false,
    };
    const { container } = render(await AppFeatures({ locale: 'de' }));
    const off = new Set(['Forum', 'Schichteinsätze', 'Bilder hochladen', 'Foto-Wettbewerb']);
    expect(outline(container)).toEqual(defaultMenu.filter((line) => !off.has(line)));
  });

  it('follow the order, the headings, the texts and the links of the editors', async () => {
    mockMenu = {
      groups: [
        {
          heading: 'custom',
          title: 'Wichtig',
          entries: [
            { entry: 'emergency', label: 'Hilfe holen' },
            ownLink('Wetter', 'https://example.com'),
          ],
        },
        { heading: 'camp', entries: [{ entry: 'map' }] },
      ],
    } as typeof mockMenu;
    const { container } = render(await AppFeatures({ locale: 'fr' }));

    expect(outline(container)).toEqual(['# Wichtig', 'Hilfe holen', 'Wetter', '# Camp', 'Carte']);
  });

  it('leave out a link without a target and one to a page the reader may not open', async () => {
    mockMenu = {
      groups: [{ heading: 'none', entries: [ownLink('Halb getippt', 'https://')] }],
    } as typeof mockMenu;
    expect(outline(render(await AppFeatures({ locale: 'de' })).container)).toEqual([]);

    mockMayOpenLink = false;
    mockMenu = {
      groups: [{ heading: 'none', entries: [ownLink('Intern', 'https://example.com')] }],
    } as typeof mockMenu;
    expect(outline(render(await AppFeatures({ locale: 'de' })).container)).toEqual([]);
  });
});
