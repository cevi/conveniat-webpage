import { releasePushDevice } from '@/lib/push/release-push-device';
import { Cookie } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import type { JWT } from 'next-auth/jwt';
import { cookies } from 'next/headers';
import { getPayload } from 'payload';

const logger = createLogger('next-auth:signing-out-device');

/**
 * The device that is signing out, which it says itself in a cookie, see `signOutOnServer`. The
 * cookie outlives a sign out whose answer was lost by a few minutes.
 */
const getSigningOutDevice = async (): Promise<string | undefined> => {
  const cookieStore = await cookies();
  const deviceId = cookieStore.get(Cookie.SIGNING_OUT_DEVICE)?.value.trim();
  return deviceId === '' ? undefined : deviceId;
};

/** Whether this request comes from a device that does not know yet whether its sign out worked. */
export const isDeviceSigningOut = async (): Promise<boolean> => {
  try {
    return (await getSigningOutDevice()) !== undefined;
  } catch {
    // Outside of a request there is no cookie to read, and a session check must not fail over it
    return false;
  }
};

/**
 * Ends the push subscriptions of the device that signs out. A failure is logged and keeps nobody
 * signed in.
 */
export const releasePushOfSigningOutDevice = async (token: JWT): Promise<void> => {
  try {
    const deviceId = await getSigningOutDevice();
    if (deviceId === undefined || token.uuid === undefined) return;

    const config = await import('@payload-config');
    const payload = await getPayload({ config: config.default });
    await releasePushDevice(payload, { userId: token.uuid, deviceId });
  } catch (error) {
    logger.warn('Could not release the push subscriptions of a signed out device', {
      'auth.user_uuid': token.uuid,
      error,
    });
  }
};
