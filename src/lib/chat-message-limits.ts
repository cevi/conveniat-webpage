import { z } from 'zod/mini';

/** The longest message one send stores. The composer splits a longer text into several sends. */
export const CHAT_MESSAGE_MAX_LENGTH = 2000;

/** The text of one message, see {@link CHAT_MESSAGE_MAX_LENGTH}. */
export const chatMessageContentSchema = z
  .string()
  .check(
    z.minLength(1, 'Message content cannot be empty.'),
    z.maxLength(CHAT_MESSAGE_MAX_LENGTH, 'Message content is too long.'),
  );
