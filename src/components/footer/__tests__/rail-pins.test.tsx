/**
 * @jest-environment jsdom
 */

import { FooterAppNavBar } from '@/components/footer/footer-app-nav-bar';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

let mockPathname = '/app/dashboard';
let mockIsDesktop = true;

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('next/navigation', () => ({ usePathname: (): string => mockPathname }));
jest.mock('@/hooks/use-is-desktop', () => ({ useIsDesktop: (): boolean => mockIsDesktop }));
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => 'authenticated' }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.ch' },
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const FLAGS = { materialEnabled: true, wristbandsEnabled: false };
const EINSATZZENTRALE = /Einsatz\u00ADzentrale/;

/** the rail of a desktop, with the server answering the given procedures */
const renderRail = (handlers: Record<string, ProcedureHandler>): TestTrpc => {
  const testTrpc = createTestTrpc({ 'railPins.updateRailPins': (input) => input, ...handlers });
  render(<FooterAppNavBar locale="de" railOnDesktop railPinFlags={FLAGS} />, {
    wrapper: testTrpc.wrapper,
  });
  return testTrpc;
};

beforeEach(() => {
  mockPathname = '/app/dashboard';
  mockIsDesktop = true;
});

describe('the pages pinned to the desktop rail', () => {
  it('pin the Einsatzzentrale for whoever reads the alerts and never chose', async () => {
    renderRail({
      'admin.getAlertAccess': () => ({ access: 'read' }),
      'railPins.getRailPins': () => ({ pins: null }),
    });
    expect(await screen.findByRole('link', { name: EINSATZZENTRALE })).toHaveAttribute(
      'href',
      '/app/einsatzzentrale',
    );
  });

  it('pin nothing for somebody without the alerts, but offer to choose', async () => {
    renderRail({
      'admin.getAlertAccess': () => ({ access: 'none' }),
      'railPins.getRailPins': () => ({ pins: null }),
    });
    expect(await screen.findByRole('button', { name: 'Seitenleiste anpassen' })).toBeVisible();
    expect(screen.queryByRole('link', { name: EINSATZZENTRALE })).not.toBeInTheDocument();
    // the tabs the CMS sets are still there
    expect(screen.getByRole('link', { name: 'Notfall' })).toBeInTheDocument();
  });

  it('keep a pinned page hidden that the user has no access to, and show the others', async () => {
    renderRail({
      'admin.getAlertAccess': () => ({ access: 'none' }),
      'railPins.getRailPins': () => ({ pins: ['einsatzzentrale', 'settings'] }),
    });
    expect(await screen.findByRole('link', { name: 'Einstellungen' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: EINSATZZENTRALE })).not.toBeInTheDocument();
  });

  it('mark the pin of the page that is shown', async () => {
    mockPathname = '/fr/app/einsatzzentrale';
    renderRail({
      'admin.getAlertAccess': () => ({ access: 'handle' }),
      'railPins.getRailPins': () => ({ pins: null }),
    });
    expect(await screen.findByRole('link', { name: EINSATZZENTRALE })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('ask for nothing on a phone, whose bar keeps the tabs', async () => {
    mockIsDesktop = false;
    const { calls } = renderRail({
      'admin.getAlertAccess': () => ({ access: 'read' }),
      'railPins.getRailPins': () => ({ pins: null }),
    });
    await waitFor(() => expect(calls.map(({ path }) => path)).toContain('admin.getAlertAccess'));
    expect(calls.map(({ path }) => path)).not.toContain('railPins.getRailPins');
    expect(screen.queryByRole('button', { name: 'Seitenleiste anpassen' })).not.toBeInTheDocument();
  });

  it('save a page the user pins in the editor, after the pins already there', async () => {
    const { calls } = renderRail({
      'admin.getAlertAccess': () => ({ access: 'read' }),
      'railPins.getRailPins': () => ({ pins: null }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Seitenleiste anpassen' }));
    fireEvent.click(await screen.findByRole('switch', { name: 'Materialdepot' }));

    await waitFor(() =>
      expect(calls).toContainEqual({
        path: 'railPins.updateRailPins',
        input: { pins: ['einsatzzentrale', 'material'] },
      }),
    );
    // the rail behind the open sheet is hidden from assistive technology until it closes
    expect(
      await screen.findByRole('link', { name: 'Materialdepot', hidden: true }),
    ).toHaveAttribute('href', '/app/material');
  });
});
