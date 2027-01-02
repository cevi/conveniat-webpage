/**
 * @jest-environment jsdom
 */

import { LoginMenuEntry } from '@/components/menu/login-menu-entry';
import type { Locale } from '@/types/types';
import { fireEvent, render, screen } from '@testing-library/react';

let mockStatus: string;
let mockForumEnabled: boolean;
const mockEnvironment = { FEATURE_ENABLE_MATERIAL_MANAGEMENT: true };
const mockLogin = jest.fn();

jest.mock('next/cache', () => ({ io: (): Promise<void> => Promise.resolve() }));
jest.mock('@/config/environment-variables', () => ({
  get environmentVariables(): typeof mockEnvironment {
    return mockEnvironment;
  },
}));
jest.mock('@/features/payload-cms/api/cached-globals', () => ({
  getAppFeatureFlagsCached: (): Promise<unknown> =>
    Promise.resolve({ forumEnabled: mockForumEnabled }),
}));
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => mockStatus }));
jest.mock('@/hooks/use-login', () => ({
  useLogin: (): unknown => ({ login: mockLogin, isConnecting: false }),
}));

const renderEntry = async (locale: Locale = 'de'): Promise<void> => {
  render(<>{await LoginMenuEntry({ locale })}</>);
};

beforeEach(() => {
  mockStatus = 'unauthenticated';
  mockForumEnabled = true;
  mockEnvironment.FEATURE_ENABLE_MATERIAL_MANAGEMENT = true;
  mockLogin.mockClear();
});

describe('the login in the menu of the app', () => {
  it('starts the login for a guest, back to the page that is open', async () => {
    await renderEntry();
    fireEvent.click(screen.getByRole('button', { name: /^Anmelden/ }));
    expect(mockLogin).toHaveBeenCalledWith();
  });

  it.each(['authenticated', 'loading'])('is not there while the session is %s', async (status) => {
    mockStatus = status;
    await renderEntry();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each([
    ['de', 'Für Chats, Forum und Materialdepot'],
    ['en', 'For chats, the forum and the material depot'],
    ['fr', 'Pour les chats, le forum et le dépôt de matériel'],
  ] as const)('says in %s what it is for', async (locale, text) => {
    await renderEntry(locale);
    expect(screen.getByText(text)).toBeVisible();
  });

  it('names only the pages that are switched on', async () => {
    mockForumEnabled = false;
    mockEnvironment.FEATURE_ENABLE_MATERIAL_MANAGEMENT = false;
    await renderEntry();
    expect(screen.getByText('Für Chats')).toBeVisible();
  });
});
