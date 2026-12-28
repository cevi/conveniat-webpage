// The module under test is server-only; the guard throws outside a Server Component.
jest.mock('server-only', () => ({}));

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    FIREBASE_SERVICE_ACCOUNT_KEY_PATH: '/tmp/service-account.json',
    NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.cevi.tools',
  },
}));

jest.mock('node:fs', () => ({
  readFileSync: (): string => JSON.stringify({ project_id: 'test' }),
}));

const mockSend = jest.fn().mockResolvedValue('projects/test/messages/1');

jest.mock('firebase-admin/app', () => ({
  ...jest.requireActual<object>('firebase-admin/app'),
  getApps: (): unknown[] => [{}],
  initializeApp: jest.fn(),
  cert: jest.fn(),
}));

jest.mock('firebase-admin/messaging', () => ({
  getMessaging: (): { send: jest.Mock } => ({ send: mockSend }),
}));

import { sendFcmNotification } from '@/lib/firebase-admin';
import {
  fitPushText,
  PUSH_BODY_MAX_BYTES,
  PUSH_TITLE_MAX_BYTES,
} from '@/utils/push-notifications/fit-push-text';
import { FirebaseError } from 'firebase-admin/app';

interface SentMessage {
  notification?: { title?: string; body?: string };
  data?: Record<string, string>;
  android?: {
    notification?: { channelId?: string; sound?: string; priority?: string; tag?: string };
    priority?: string;
    data?: Record<string, string>;
  };
  apns?: {
    headers?: Record<string, string>;
    payload?: {
      aps?: { sound?: string; 'interruption-level'?: string; 'thread-id'?: string };
      notificationType?: string;
      tag?: string;
      data?: Record<string, string>;
    };
  };
}

const lastSentMessage = (): SentMessage => {
  const calls = mockSend.mock.calls as unknown[][];
  return calls.at(-1)?.[0] as SentMessage;
};

/** Size of `value` on the wire, which is what FCM and APNs hold against their limit. */
const jsonBytes = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).length;

const sendEmergency = (): Promise<unknown> =>
  sendFcmNotification('token-1', {
    title: 'Notfall',
    body: 'Einsatz',
    data: { notificationType: 'emergency' },
  });

const sendChatMessage = (): Promise<unknown> =>
  sendFcmNotification('token-1', {
    title: 'Cevi Uster',
    body: 'Anna: Hoi zäme',
    data: { chatId: 'chat-1', notificationId: 'log-1', tag: 'chat:chat-1', stack: 'true' },
  });

describe('sendFcmNotification', () => {
  beforeEach(() => {
    mockSend.mockClear();
  });

  /**
   * `conveniat27-push` is what the shell creates at startup. This constant used to
   * name `konekta-push`, copied from cevi/konekta-app without updating for this app's
   * real channel id (#1583) - leaving every push to be placed by FCM's fallback chain
   * rather than by this field.
   */
  it('addresses the Android channel the native app actually creates', async () => {
    await sendFcmNotification('token-1', { title: 'Alarm', body: 'Einsatz', data: {} });

    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(lastSentMessage().android?.notification?.channelId).toBe('conveniat27-push');
  });

  it('leaves a regular push undeclared, so the shell renders it on the chat channel', async () => {
    await sendFcmNotification('token-1', { title: 'Alarm', body: 'Einsatz', data: {} });

    const message = lastSentMessage();
    expect(message.data?.['notificationType']).toBeUndefined();
    expect(message.android?.data?.['notificationType']).toBeUndefined();
    expect(message.apns?.payload?.aps?.['interruption-level']).toBeUndefined();
  });

  describe('emergency notifications', () => {
    it('routes the backgrounded Android push to the siren channel', async () => {
      await sendEmergency();

      const message = lastSentMessage();
      expect(message.android?.notification?.channelId).toBe('conveniat27-emergency');
      // Below API 26 there is no channel to carry the siren, so name the raw resource.
      expect(message.android?.notification?.sound).toBe('emergency_siren');
    });

    it('names the bundled siren and a time-sensitive level for backgrounded iOS', async () => {
      await sendEmergency();

      const aps = lastSentMessage().apns?.payload?.aps;
      expect(aps?.sound).toBe('emergency_siren.caf');
      expect(aps?.['interruption-level']).toBe('time-sensitive');
    });

    /**
     * Firebase hands a foreground message to the shell instead of rendering it, so the
     * channel named above is never consulted; the shell picks the channel from this data
     * field instead. Two of these placements are the ones it actually reads - `android.data`
     * (which *replaces* the top-level `data` on Android rather than merging with it) and
     * `apns.payload` top level (which merges into the iOS `userInfo`). The remaining two
     * mirror the field alongside its siblings in the same blocks, so the whole payload
     * stays uniform; asserted here to keep a future edit from splitting them apart.
     */
    it('carries the type in every data payload alongside its siblings', async () => {
      await sendEmergency();

      const message = lastSentMessage();
      expect(message.data?.['notificationType']).toBe('emergency');
      expect(message.android?.data?.['notificationType']).toBe('emergency');
      expect(message.apns?.payload?.notificationType).toBe('emergency');
      expect(message.apns?.payload?.data?.['notificationType']).toBe('emergency');
    });
  });

  it('keeps the high priority and legacy sound fields alongside the channel', async () => {
    await sendFcmNotification('token-1', { title: 'Alarm', body: 'Einsatz', data: {} });

    const message = lastSentMessage();
    // Below API 26 there is no channel, so sound and display priority carry the banner.
    expect(message.android?.notification?.sound).toBe('default');
    expect(message.android?.notification?.priority).toBe('high');
    // Delivery priority is a different field at a different nesting level.
    expect(message.android?.priority).toBe('high');
    // iOS has no channels; its sound must keep coming from the APNs payload.
    expect(message.apns?.payload?.aps?.sound).toBe('default');
  });

  it('reports success when the send resolves', async () => {
    const result = await sendFcmNotification('token-1', {
      title: 'Alarm',
      body: 'Einsatz',
      data: {},
    });

    expect(result.success).toBe(true);
  });

  // The caller drops the device on this code, so a dead token has to arrive with it.
  it('hands back the FCM error code of a rejected send', async () => {
    mockSend.mockRejectedValueOnce(
      new FirebaseError({
        code: 'messaging/registration-token-not-registered',
        message: 'Requested entity was not found.',
      }),
    );

    const result = await sendFcmNotification('token-1', {
      title: 'Alarm',
      body: 'Einsatz',
      data: {},
    });

    expect(result).toEqual({
      success: false,
      error: 'Requested entity was not found.',
      errorCode: 'messaging/registration-token-not-registered',
    });
  });

  /**
   * FCM and APNs reject anything above 4096 bytes. What APNs receives is `apns.payload` with
   * the FCM data keys merged into its root, and FCM adds keys of its own (`gcm.message_id`,
   * `google.c.*`) on top, which is what the reserve is for.
   */
  it('stays under the 4096 byte limit with a title and body at their caps', async () => {
    const worstCaseText = '"Grüezi" 😀\n'.repeat(500);
    await sendFcmNotification('token-1', {
      title: fitPushText(worstCaseText, PUSH_TITLE_MAX_BYTES),
      body: fitPushText(worstCaseText, PUSH_BODY_MAX_BYTES),
      data: {
        url: '/app/chat/0b6e1c52-9a57-4bbf-9f8e-2d1c4a7e3f10',
        chatId: '0b6e1c52-9a57-4bbf-9f8e-2d1c4a7e3f10',
        messageId: '5f2d8a41-7c3e-4b9a-8e16-9d0f2c7b4a63',
        notificationId: 'cmg4x9k2p0001qz8h3v7w5t1e',
        ignoreIfAppOpen: 'false',
        ignoreIfUrlMatches: 'true',
        notificationType: 'emergency',
        tag: 'emergency:0b6e1c52-9a57-4bbf-9f8e-2d1c4a7e3f10:5f2d8a41-7c3e-4b9a-8e16-9d0f2c7b4a63',
      },
    });

    const message = lastSentMessage();
    const fcmReserve = 300;
    const apnsPayload = { ...message.apns?.payload, ...message.data };
    const androidMessage = {
      notification: message.android?.notification,
      data: { ...message.data, ...message.android?.data },
    };
    expect(jsonBytes(apnsPayload) + fcmReserve).toBeLessThanOrEqual(4096);
    expect(jsonBytes(androidMessage) + fcmReserve).toBeLessThanOrEqual(4096);
  });

  describe('notification tags', () => {
    it('posts the Android notification under the tag, so the next message replaces it', async () => {
      await sendChatMessage();

      const message = lastSentMessage();
      expect(message.android?.notification?.tag).toBe('chat:chat-1');
      // The shell reads the tag of a foreground push from here, which replaces `data`.
      expect(message.android?.data?.['tag']).toBe('chat:chat-1');
      expect(message.android?.data?.['stack']).toBe('true');
    });

    it('groups the iOS notifications of a chat by the tag, one per message', async () => {
      await sendChatMessage();

      const apns = lastSentMessage().apns;
      expect(apns?.payload?.aps?.['thread-id']).toBe('chat:chat-1');
      expect(apns?.payload?.tag).toBe('chat:chat-1');
      // A retry of the same push still collapses, a new message does not.
      expect(apns?.headers?.['apns-collapse-id']).toBe('log-1');
    });

    it('sends a chat message for the Android app that draws it as data only', async () => {
      await sendFcmNotification('token-1', {
        title: 'Cevi Uster',
        body: 'Anna: Hoi zäme',
        timeToLiveSeconds: 60,
        data: { chatId: 'chat-1', notificationId: 'log-1', tag: 'chat:chat-1', stack: 'true' },
        conversation: { senderName: 'Anna', text: 'Hoi zäme', isGroup: true },
      });

      const message = lastSentMessage();
      // Nothing Android would draw by itself, so the app's service gets the message.
      expect(message.notification).toBeUndefined();
      expect(message.android?.notification).toBeUndefined();
      expect(message.apns).toBeUndefined();
      expect(message.android?.priority).toBe('high');
      expect(message.android?.data).toEqual(
        expect.objectContaining({
          title: 'Cevi Uster',
          tag: 'chat:chat-1',
          stack: 'true',
          notificationId: 'log-1',
          senderName: 'Anna',
          text: 'Hoi zäme',
          isGroup: 'true',
        }),
      );
    });

    it('tells the app that draws a chat where to report its delivery', async () => {
      const chat = {
        title: 'Cevi Uster',
        body: 'Anna: Hoi zäme',
        conversation: { senderName: 'Anna', text: 'Hoi zäme', isGroup: true },
      };

      await sendFcmNotification('token-1', {
        ...chat,
        data: { notificationId: 'log-1', tag: 'chat:chat-1', stack: 'true' },
      });
      // the deployment that sent it, which holds the log row
      expect(lastSentMessage().android?.data?.['deliveryReportUrl']).toBe(
        'https://conveniat27.cevi.tools/api/trpc/pushTracking.markDelivered?batch=1',
      );

      // without a log row there is nothing to report
      await sendFcmNotification('token-1', {
        ...chat,
        data: { tag: 'chat:chat-1', stack: 'true' },
      });
      expect(lastSentMessage().android?.data?.['deliveryReportUrl']).toBeUndefined();

      // a push Android draws itself runs no app code, and the page reports it in the foreground
      await sendFcmNotification('token-1', {
        title: 'Lagerinfo',
        body: 'Znacht verschoben',
        data: { notificationId: 'log-2' },
      });
      expect(lastSentMessage().android?.data?.['deliveryReportUrl']).toBeUndefined();
      expect(lastSentMessage().data?.['deliveryReportUrl']).toBeUndefined();
    });

    it('leaves a push without a tag untagged everywhere', async () => {
      await sendFcmNotification('token-1', { title: 'Test', body: 'Push', data: {} });

      const message = lastSentMessage();
      expect(message.android?.notification?.tag).toBeUndefined();
      expect(message.android?.data?.['tag']).toBeUndefined();
      expect(message.apns?.payload?.aps?.['thread-id']).toBeUndefined();
      expect(message.data?.['stack']).toBeUndefined();
    });
  });
});
