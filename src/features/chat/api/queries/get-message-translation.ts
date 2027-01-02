import { environmentVariables } from '@/config/environment-variables';
import { chatError } from '@/features/chat/api/chat-errors';
import { messageTextOf } from '@/features/chat/components/chat-view/message/utils/message-editing';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { translateTexts } from '@/features/payload-cms/payload-cms/services/google-translate';
import { canReadChatAsAdmin } from '@/lib/chat-admin-access';
import { TRANSLATABLE_CHAT_TYPES } from '@/lib/chat-shared';
import { ChatCapability, MessageType } from '@/lib/prisma/enums';
import { invariantError } from '@/trpc/error-formatter';
import { trpcBaseProcedure } from '@/trpc/init';
import { rateLimit } from '@/trpc/middleware/rate-limit';
import { accountLanguageOf } from '@/utils/account-language';
import { z } from 'zod';

/** Somebody waits for it with the original in front of them, so a slow answer is given up early. */
const TRANSLATION_TIMEOUT_MS = 8000;

/** A long chat asks for all its messages at once; this lets a few of them open in a minute. */
const TRANSLATIONS_PER_MINUTE = 300;

/**
 * A message of somebody else in the language of the reader's app, in a chat with
 * `LIVE_TRANSLATION`. Without `text` there is nothing to translate, and with `isOff` nobody looked,
 * because the chat or the server does not translate.
 *
 * The text goes to Google, so only when it has to: not in any other chat, and not when the app of
 * the sender is in the reader's language. What language it really is in, Google says, because
 * people also write in another one than that of their app.
 */
export const getMessageTranslation = trpcBaseProcedure
  .use(
    rateLimit({
      name: 'chat.getMessageTranslation',
      limit: TRANSLATIONS_PER_MINUTE,
      windowMs: 60_000,
      refuse: () => chatError('TOO_MANY_REQUESTS', 'tooManyTranslations'),
    }),
  )
  .input(
    z.object({
      messageId: z.string(),
      locale: z.enum(LOCALE),
      // tells the translations of an edited message apart in the cache of the browser
      editedAt: z.date().optional(),
    }),
  )
  .query(async ({ ctx, input }): Promise<{ text?: string; isOff?: true }> => {
    const { prisma, user } = ctx;
    const message = await prisma.message.findUnique({
      where: { uuid: input.messageId },
      select: {
        type: true,
        deletedAt: true,
        senderId: true,
        chatId: true,
        sender: { select: { locale: true } },
        contentVersions: { orderBy: { revision: 'desc' }, take: 1, select: { payload: true } },
        chat: {
          select: {
            type: true,
            capabilities: true,
            chatMemberships: { where: { userId: user.uuid }, select: { userId: true } },
          },
        },
      },
    });

    // a message of a chat the reader may not read answers like one that does not exist
    const mayRead =
      message !== null &&
      (message.chat.chatMemberships.length > 0 ||
        (await canReadChatAsAdmin(prisma, user, message.chatId)));
    if (!mayRead) throw invariantError('NOT_FOUND', 'Message not found or access denied');

    const isTranslated =
      message.chat.capabilities.includes(ChatCapability.LIVE_TRANSLATION) &&
      TRANSLATABLE_CHAT_TYPES.includes(message.chat.type);
    if (!isTranslated || (environmentVariables.GOOGLE_TRANSLATE_API_KEY ?? '') === '')
      return { isOff: true };
    if (message.type !== MessageType.TEXT_MSG || message.deletedAt !== null) return {};
    if (message.senderId === null || message.senderId === user.uuid) return {};
    if (accountLanguageOf(message.sender?.locale) === input.locale) return {};

    const text = messageTextOf(message.contentVersions[0]?.payload ?? {});
    if (text === undefined) return {};

    const [result] = await translateTexts([text], input.locale, undefined, {
      timeoutMs: TRANSLATION_TIMEOUT_MS,
      // the browser asks again
      maxAttempts: 1,
    });
    // `fr-CA` is French as well
    const isOwnLanguage = result?.detectedSourceLanguage?.split('-')[0] === input.locale;
    if (result === undefined || isOwnLanguage || result.translatedText.trim() === text.trim()) {
      return {};
    }
    return { text: result.translatedText };
  });
