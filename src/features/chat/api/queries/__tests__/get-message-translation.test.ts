import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/redis', () => ({ redis: { eval: jest.fn().mockResolvedValue(1) } }));
const environmentVariables: Record<string, string> = {};
jest.mock('@/config/environment-variables', () => ({
  get environmentVariables(): Record<string, string> {
    return environmentVariables;
  },
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
const canReadChatAsAdmin = jest.fn();
jest.mock('@/lib/chat-admin-access', () => ({
  canReadChatAsAdmin: (...parameters: unknown[]): unknown => canReadChatAsAdmin(...parameters),
}));
// Only the wire transformer; a direct caller never serializes anything.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { getMessageTranslation } from '@/features/chat/api/queries/get-message-translation';

const message = {
  type: 'TEXT_MSG',
  deletedAt: null as Date | null,
  senderId: 'lea' as string | null,
  chatId: 'alert',
  sender: { locale: 'fr' as string | null },
  contentVersions: [{ payload: { text: 'Un enfant est tombé.' } as unknown }],
  chat: {
    type: 'EMERGENCY',
    capabilities: ['CAN_SEND_MESSAGES', 'LIVE_TRANSLATION'],
    chatMemberships: [{ userId: 'nils' }],
  },
};

const ask = (stored: unknown, locale: 'de' | 'fr' | 'en' = 'de'): Promise<object> =>
  createCallerFactory(createTRPCRouter({ getMessageTranslation }))({
    user: { uuid: 'nils', group_ids: [] },
    prisma: { message: { findUnique: () => Promise.resolve(stored) } },
    locale: 'de',
  } as unknown as Context).getMessageTranslation({ messageId: 'm1', locale });

/** What was sent to Google. */
const sent = (): unknown[] =>
  jest
    .mocked(globalThis.fetch)
    .mock.calls.map(([, init]) => JSON.parse(init?.body as string) as unknown);

const googleAnswers = (translatedText: string, detectedSourceLanguage: string): void => {
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() =>
      Promise.resolve(
        Response.json({ data: { translations: [{ translatedText, detectedSourceLanguage }] } }),
      ),
    );
};

beforeEach(() => {
  environmentVariables['GOOGLE_TRANSLATE_API_KEY'] = 'key';
  canReadChatAsAdmin.mockResolvedValue(false);
  googleAnswers('Ein Kind ist gestürzt.', 'fr');
});
afterEach(() => jest.restoreAllMocks());

describe('getMessageTranslation', () => {
  it('translates into the language of the reader and lets Google find the one of the text', async () => {
    await expect(ask(message)).resolves.toEqual({ text: 'Ein Kind ist gestürzt.' });
    expect(sent()).toEqual([{ q: ['Un enfant est tombé.'], target: 'de', format: 'text' }]);
  });

  it('translates when the language of the sender is not known', async () => {
    await expect(ask({ ...message, sender: { locale: null } })).resolves.toEqual({
      text: 'Ein Kind ist gestürzt.',
    });
  });

  it.each([
    ['the app of the sender is in the same language', { sender: { locale: 'de' } }],
    ['the reader wrote it', { senderId: 'nils' }],
    ['the app wrote it', { senderId: null, sender: null }],
    ['it is deleted', { deletedAt: new Date() }],
    ['it is an image', { type: 'IMAGE_MSG' }],
  ])('sends nothing to Google when %s', async (_reason, change) => {
    await expect(ask({ ...message, ...change })).resolves.toEqual({});
    expect(sent()).toEqual([]);
  });

  it.each([
    ['the chat is not translated', { capabilities: [] }],
    ['the chat is part of the forum', { type: 'FORUM' }],
  ])('sends nothing to Google and says it is off when %s', async (_reason, change) => {
    await expect(ask({ ...message, chat: { ...message.chat, ...change } })).resolves.toEqual({
      isOff: true,
    });
    expect(sent()).toEqual([]);
  });

  it('sends nothing to Google and says it is off without a key', async () => {
    delete environmentVariables['GOOGLE_TRANSLATE_API_KEY'];
    await expect(ask(message)).resolves.toEqual({ isOff: true });
    expect(sent()).toEqual([]);
  });

  it('has nothing to add to a text in the language of the reader, or one that stays the same', async () => {
    googleAnswers('Ein Kind ist gefallen.', 'de');
    await expect(ask(message)).resolves.toEqual({});
    googleAnswers('Un enfant est tombé.', 'es');
    await expect(ask(message)).resolves.toEqual({});
  });

  it('refuses a reader who is not in the chat, unless they read the alerts', async () => {
    const foreign = { ...message, chat: { ...message.chat, chatMemberships: [] } };
    await expect(ask(foreign)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(ask(null)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(sent()).toEqual([]);

    canReadChatAsAdmin.mockResolvedValue(true);
    await expect(ask(foreign)).resolves.toEqual({ text: 'Ein Kind ist gestürzt.' });
  });

  it('asks Google once and fails when it does not answer', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('timeout'));
    await expect(ask(message)).rejects.toThrow('timeout');
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
});
