/**
 * @jest-environment jsdom
 */

import { PhonePushHint } from '@/features/chat/components/chat-view/phone-push-hint';
import { createTestTrpc } from '@/trpc/test-trpc';
import { render, screen } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-is-desktop', () => ({ useIsDesktop: (): boolean => true }));
jest.mock('@/features/chat/context/in-app-design-context', () => ({
  useInAppDesign: (): boolean => false,
}));
// this browser holds no push subscription of its own
jest.mock('@/utils/push-notifications/push-manager-utils', () => ({
  getPushSubscription: (): Promise<void> => Promise.resolve(),
}));

const renderHint = (phone: Record<string, boolean>): void => {
  const { wrapper } = createTestTrpc({
    'nativePush.getPhonePushStatus': () => Promise.resolve(phone),
  });
  render(<PhonePushHint chatId="chat-1" />, { wrapper });
};

describe('PhonePushHint', () => {
  it('says that new messages reach the phone while its notifications are on', async () => {
    renderHint({ hasActivePhone: true, hasPhoneWithNotificationsOff: false });

    expect(
      await screen.findByText('Neue Nachrichten meldet dir die App auf dem Handy.'),
    ).toBeInTheDocument();
  });

  it('says that notifications are off on the phone and how to turn them on', async () => {
    renderHint({ hasActivePhone: false, hasPhoneWithNotificationsOff: true });

    expect(
      await screen.findByText(/Auf deinem Handy sind die Benachrichtigungen der App ausgeschaltet/),
    ).toBeInTheDocument();
    expect(screen.getByText(/in den Einstellungen des Handys/)).toBeInTheDocument();
    expect(screen.queryByText(/Neue Nachrichten meldet dir/)).not.toBeInTheDocument();
  });

  it('reads an answer cached before the phone could report its notifications', async () => {
    renderHint({ hasActivePhone: true });

    expect(
      await screen.findByText('Neue Nachrichten meldet dir die App auf dem Handy.'),
    ).toBeInTheDocument();
  });
});
