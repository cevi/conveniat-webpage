import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  cutTrpc,
  downloadOfflinePages,
  mockAppBackend,
  NATIVE_APP_USER_AGENT,
  waitForPersisted,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import { signIn } from './fixtures/sign-in';

test.use({ userAgent: NATIVE_APP_USER_AGENT, viewport: { width: 390, height: 844 } });

/** The phone's side of the push bridge: allowed, and with a token. */
const allowPushOnPhone = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const send = (type: string, payload: unknown): boolean =>
      globalThis.dispatchEvent(
        new CustomEvent('app-webview-native-push-event', { detail: { type, payload } }),
      );
    const answer = (): void => {
      setTimeout(() => {
        send('native-push-status', { authorizationLabel: 'authorized', hasToken: true });
        send('native-push-token', { token: 'token-of-the-phone', platform: 'android' });
      }, 50);
    };
    Object.assign(globalThis, {
      AppWebViewNativePush: {
        getStatus: answer,
        requestPermission: answer,
        deleteToken: (): void => {},
        openSettings: (): void => {},
      },
    });
  });
};

test('the push settings open offline as they were chosen, and lead back to Einstellungen', async ({
  page,
  context,
}) => {
  await signIn(context);
  await mockAppBackend(context);
  await allowPushOnPhone(page);
  const settingsRow = page.getByRole('link', { name: /Push-Benachrichtigungen/ });

  // the push page itself is never opened online, only downloaded
  await page.goto('/app/settings');
  await expect(settingsRow).toContainText('An, ausser für Chats');
  await waitForServiceWorker(page);
  await waitForPersisted(page, 'pushSwitches.getPushSwitches');
  await downloadOfflinePages(page);
  await context.setOffline(true);
  await cutTrpc(context);

  await page.goto('/app/settings/push');
  await expect(page.getByRole('heading', { name: 'Push-Benachrichtigungen' })).toBeVisible();
  await expect(page.getByText('Auf diesem Gerät an')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Forum' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Chats' })).not.toBeChecked();

  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(settingsRow).toContainText('An, ausser für Chats');
  await settingsRow.click();
  await expect(page.getByText('Push erhalten für')).toBeVisible();
});
