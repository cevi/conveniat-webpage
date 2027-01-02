/**
 * @jest-environment jsdom
 */

import { AppFeatures } from '@/components/menu/app-features';
import { render } from '@testing-library/react';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type React from 'react';

jest.mock('next/cache', () => ({ io: async (): Promise<void> => {} }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    FEATURE_ENABLE_STORY: true,
    FEATURE_ENABLE_NFC_WRISTBANDS: true,
    FEATURE_ENABLE_MATERIAL_MANAGEMENT: true,
  },
}));
// every toggle an editor can switch on in the CMS, switched on
jest.mock('@/features/payload-cms/api/cached-globals', () => ({
  getAppMenuCached: (): Promise<object> => Promise.resolve({}),
  getAppFeatureFlagsCached: (): Promise<Record<string, boolean>> =>
    Promise.resolve(new Proxy({}, { get: (): boolean => true })),
}));
jest.mock('@/components/menu/app-feature-menu-item', () => ({
  AppFeatureMenuItem: ({ href }: { href: string }): React.JSX.Element => <a href={href}>{href}</a>,
}));
// these ask the server whether to show themselves; their own tests cover their links
jest.mock('@/components/menu/story-menu-item', () => ({
  StoryMenuItem: (): undefined => undefined,
}));
jest.mock('@/components/menu/wristbands-menu-item', () => ({
  WristbandsMenuItem: (): undefined => undefined,
}));
jest.mock('@/components/menu/einsatzzentrale-menu-item', () => ({
  EinsatzzentraleMenuItem: (): undefined => undefined,
}));

const APP_PAGES = path.join(process.cwd(), 'src/app/(frontend)/[locale]/[design]/(app-pages)');

/** Whether a page serves `href`: its own `page.tsx`, or that of an optional catch-all below it. */
const hasPage = (href: string): boolean => {
  const directory = path.join(APP_PAGES, href);
  if (existsSync(path.join(directory, 'page.tsx'))) return true;
  if (!existsSync(directory)) return false;
  return readdirSync(directory).some(
    (entry) => entry.startsWith('[[...') && existsSync(path.join(directory, entry, 'page.tsx')),
  );
};

describe('the app features in the menu', () => {
  it('lead only to pages that exist, whatever the CMS switches on', async () => {
    const { container } = render(await AppFeatures({ locale: 'de' }));
    const hrefs = [...container.querySelectorAll('a')].map((link) => link.getAttribute('href'));

    expect(hrefs.length).toBeGreaterThan(0);
    const missing = hrefs.filter((href) => href === null || !hasPage(href));
    expect(missing).toEqual([]);
  });
});
