import { createLogger } from '@/utils/server-logger';
import type { BasePayload } from 'payload';

const logger = createLogger('push:release-device');

/**
 * Ends every subscription a user holds on one device, native and web, so a shared phone stops
 * receiving their chats once they log out. Keyed on the device id rather than the token: the page
 * does not know the native token, and the id is on every row a registration has touched since
 * #1427. The id comes from the client, so it only ever reaches the rows of that user.
 */
export async function releasePushDevice(
  payload: BasePayload,
  { userId, deviceId }: { userId: string; deviceId: string },
): Promise<void> {
  const deleted = await payload.delete({
    collection: 'push-notification-subscriptions',
    where: { and: [{ user: { equals: userId } }, { deviceId: { equals: deviceId } }] },
  });

  logger.debug('Device released', {
    'user.id': userId,
    'subscription.removed.count': deleted.docs.length,
  });
}
