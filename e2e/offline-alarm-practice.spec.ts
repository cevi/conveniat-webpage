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

test.use({
  userAgent: NATIVE_APP_USER_AGENT,
  viewport: { width: 390, height: 844 },
  geolocation: { latitude: 47.35, longitude: 8.72, accuracy: 12 },
  permissions: ['geolocation'],
});

test('the alarm can be practised offline, and the tab leads to the real one', async ({
  page,
  context,
}) => {
  await signIn(context);
  await mockAppBackend(context);
  const practiceRow = page.getByRole('link', { name: /Alarm üben/ });

  // the practice itself is never opened online, only downloaded
  await page.goto('/app/emergency');
  await expect(practiceRow).toBeVisible();
  await waitForServiceWorker(page);
  await waitForPersisted(page, 'emergency.getAlertSettings');
  await downloadOfflinePages(page);
  await context.setOffline(true);
  await cutTrpc(context);

  await practiceRow.click();
  const slider = page.getByRole('slider', { name: 'Alarm üben' });
  await expect(slider).toBeVisible();
  await expect(
    page.getByRole('slider', { name: 'Alarmieren' }).filter({ visible: true }),
  ).toHaveCount(0);
  for (let step = 0; step < 4; step++) await slider.press('ArrowRight');

  await expect(page.getByText('Es wurde nichts gesendet.')).toBeVisible();
  await expect(page.getByText('Kein Internet')).toBeVisible();
  await expect(page.getByText('Standort gefunden')).toBeVisible();

  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(practiceRow).toBeVisible();
  await expect(page.getByRole('link', { name: 'Notfall anrufen' })).toBeVisible();

  // opened straight from the address as well
  await page.goto('/app/emergency/practice');
  await expect(slider).toBeVisible();
});
