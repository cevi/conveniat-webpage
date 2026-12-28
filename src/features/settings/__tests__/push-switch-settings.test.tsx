/**
 * @jest-environment jsdom
 */

import { NativePushProvider } from '@/components/native-push-provider';
import { PushNotificationSettings } from '@/features/settings/push-notification-settings';
import { PushSettingsRow } from '@/features/settings/push-settings-row';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import type { Locale } from '@/types/types';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

jest.mock('next/navigation', () => ({ useRouter: (): unknown => ({ push: jest.fn() }) }));
jest.mock('@/utils/login-handler', () => ({ handleLogin: jest.fn() }));
jest.mock('posthog-js', () => ({ __esModule: true, default: { capture: jest.fn() } }));

let mockAuthStatus: string;
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => mockAuthStatus }));
let mockPushState: Record<string, unknown>;
jest.mock('@/hooks/use-push-notification-state', () => ({
  usePushNotificationState: (): Record<string, unknown> => mockPushState,
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const allOn = { announcements: true, chats: true, forum: true, reminders: true };

const renderSettings = (
  handlers: Record<string, ProcedureHandler> = {},
  prepare: (testTrpc: TestTrpc) => void = () => {},
  Settings: React.FC<{ locale: Locale }> = PushNotificationSettings,
): TestTrpc => {
  const testTrpc = createTestTrpc({
    'pushSwitches.getPushSwitches': () => allOn,
    'schedule.reminders.getReminderSettings': () => ({
      leadMinutes: 5,
      atStart: true,
      hasPushDevice: true,
    }),
    ...handlers,
  });
  prepare(testTrpc);
  render(
    <NativePushProvider>
      <Settings locale="de" />
    </NativePushProvider>,
    { wrapper: testTrpc.wrapper },
  );
  return testTrpc;
};

const switchOf = (name: string): HTMLElement => screen.getByRole('switch', { name });

beforeEach(() => {
  mockAuthStatus = 'authenticated';
  mockPushState = {
    isChecked: true,
    isSupported: true,
    isSubscribed: true,
    isLoading: false,
    errorMessage: undefined,
    isBlocked: false,
    toggleSubscription: jest.fn(),
  };
});

describe('the choice of pushes', () => {
  it('offers a switch per kind while push is on, and none for the emergency', async () => {
    renderSettings();

    for (const name of ['Ankündigungen', 'Chats', 'Forum', 'Erinnerungen']) {
      await waitFor(() => expect(switchOf(name)).toBeEnabled());
      expect(switchOf(name)).toBeChecked();
    }
    expect(screen.getByText('Notfall')).toBeInTheDocument();
    expect(screen.getByText('Immer an')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Notfall' })).not.toBeInTheDocument();
  });

  it('says that nothing arrives, not even an emergency, while push is off', () => {
    mockPushState = { ...mockPushState, isSubscribed: false };
    renderSettings();

    expect(screen.getByText(/auch kein Notfall/)).toBeInTheDocument();
    expect(screen.getAllByRole('switch')).toHaveLength(1);
  });

  it('claims neither while the browser has not answered yet', () => {
    mockPushState = { ...mockPushState, isChecked: false, isSubscribed: false };
    renderSettings();

    expect(screen.queryByText(/auch kein Notfall/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('switch')).toHaveLength(1);
  });

  it('shows a visitor who is not logged in only the main switch', () => {
    mockAuthStatus = 'unauthenticated';
    renderSettings();

    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(screen.queryByText(/auch kein Notfall/)).not.toBeInTheDocument();
  });

  it('turns one kind off once the server has stored it', async () => {
    const { promise: answer, resolve: answerWith } = Promise.withResolvers<unknown>();
    const { calls } = renderSettings({
      'pushSwitches.updatePushSwitch': () => answer,
    });
    await waitFor(() => expect(switchOf('Chats')).toBeEnabled());

    fireEvent.click(switchOf('Chats'));

    // still on, and says it is working, until it is stored
    await waitFor(() => expect(switchOf('Chats')).toBeDisabled());
    expect(switchOf('Chats')).toBeChecked();
    await act(async () => {
      answerWith({ ...allOn, chats: false });
      await Promise.resolve();
    });

    await waitFor(() => expect(switchOf('Chats')).not.toBeChecked());
    expect(switchOf('Forum')).toBeChecked();
    expect(calls).toContainEqual({
      path: 'pushSwitches.updatePushSwitch',
      input: { name: 'chats', enabled: false },
    });
  });

  it('keeps both when two kinds are turned off right after each other', async () => {
    let stored = allOn;
    const answers: (() => void)[] = [];
    renderSettings({
      'pushSwitches.updatePushSwitch': (input) => {
        const { name, enabled } = input as { name: string; enabled: boolean };
        stored = { ...stored, [name]: enabled };
        const answer = stored;
        return new Promise((resolve) => answers.push(() => resolve(answer)));
      },
    });
    await waitFor(() => expect(switchOf('Chats')).toBeEnabled());

    fireEvent.click(switchOf('Chats'));
    fireEvent.click(switchOf('Forum'));
    // the network may bring the answers in any order, so the latest is let through first
    for (let answered = 0; answered < 2; answered++) {
      await waitFor(() => expect(answers.length).toBeGreaterThan(0));
      await act(async () => {
        answers.pop()?.();
        await Promise.resolve();
      });
    }

    await waitFor(() => expect(switchOf('Forum')).toBeEnabled());
    await waitFor(() => expect(switchOf('Chats')).toBeEnabled());
    expect(switchOf('Chats')).not.toBeChecked();
    expect(switchOf('Forum')).not.toBeChecked();
  });

  it('asks the server on opening, even when the phone holds a fresh answer', async () => {
    renderSettings(
      { 'pushSwitches.getPushSwitches': () => ({ ...allOn, chats: false }) },
      ({ queryClient, trpc }) =>
        queryClient.setQueryData(trpc.pushSwitches.getPushSwitches.queryKey(), allOn),
    );

    await waitFor(() => expect(switchOf('Chats')).not.toBeChecked());
  });

  it('stays as it is and says so when saving fails, as without a network', async () => {
    renderSettings({
      'pushSwitches.updatePushSwitch': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await waitFor(() => expect(switchOf('Forum')).toBeEnabled());

    fireEvent.click(switchOf('Forum'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Konnte nicht gespeichert werden');
    expect(switchOf('Forum')).toBeChecked();
  });

  it('hides the times of the reminders while they are off and shows them as chosen after', async () => {
    renderSettings({
      'pushSwitches.updatePushSwitch': (input) => ({
        ...allOn,
        reminders: (input as { enabled: boolean }).enabled,
      }),
    });
    await waitFor(() => expect(switchOf('Erinnerungen')).toBeEnabled());

    fireEvent.click(switchOf('Erinnerungen'));
    await waitFor(() => expect(screen.queryByText('Vorher')).not.toBeInTheDocument());

    fireEvent.click(switchOf('Erinnerungen'));
    expect(await screen.findByRole('button', { name: '5 min' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('reads a cache of another version as on', async () => {
    renderSettings({}, ({ queryClient, trpc }) => {
      queryClient.setQueryData(trpc.pushSwitches.getPushSwitches.queryKey(), {
        chats: false,
      } as unknown as typeof allOn);
    });

    await waitFor(() => expect(switchOf('Forum')).toBeEnabled());
    expect(switchOf('Forum')).toBeChecked();
    expect(switchOf('Chats')).not.toBeChecked();
  });
});

const renderRow = (switches: ProcedureHandler): TestTrpc =>
  renderSettings({ 'pushSwitches.getPushSwitches': switches }, undefined, PushSettingsRow);

describe('the row in Einstellungen', () => {
  it.each([
    [{}, 'An für alles'],
    [{ chats: false }, 'An, ausser für Chats'],
    [{ chats: false, forum: false }, 'An, ausser für Chats und Forum'],
    [
      { announcements: false, chats: false, forum: false, reminders: false },
      'Nur für Notfall und Warnungen an',
    ],
  ])('says for %j: %s', async (off, text) => {
    renderRow(() => ({ ...allOn, ...off }));

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/app/settings/push');
  });

  it('says that push is off here, whatever is chosen', async () => {
    mockPushState = { ...mockPushState, isSubscribed: false };
    const { calls } = renderRow(() => allOn);

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.getByText('Auf diesem Gerät aus')).toBeInTheDocument();
  });

  it('does not claim everything is on while the choice is not known', async () => {
    const { calls } = renderRow(() => {
      throw new TypeError('Failed to fetch');
    });

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.getByText('Auf diesem Gerät an')).toBeInTheDocument();
    expect(screen.queryByText(/An für alles/)).not.toBeInTheDocument();
  });

  it.each([
    ['the session is read', (): void => void (mockAuthStatus = 'loading')],
    ['the browser answers', (): void => void (mockPushState = { isChecked: false })],
  ])('claims neither on nor off until %s', (_what, arrange) => {
    arrange();
    renderRow(() => allOn);

    expect(screen.getByText('Wichtige Updates zum Lager')).toBeInTheDocument();
  });
});
