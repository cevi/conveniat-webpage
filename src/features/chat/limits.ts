import { z } from 'zod/mini';

/** The bounds of a group's name, trimmed. A longer name ends up in push titles. */
export const CHAT_NAME_MIN_LENGTH = 3;
export const CHAT_NAME_MAX_LENGTH = 50;

/**
 * A group's name as the forms and the routers accept it, trimmed. `zod/mini` keeps the forms'
 * bundle small; a regular `z.object` takes it as a field.
 */
export const chatNameSchema = z
  .string()
  .check(z.trim(), z.minLength(CHAT_NAME_MIN_LENGTH), z.maxLength(CHAT_NAME_MAX_LENGTH));

/** Why a chat name is refused, or `undefined` when {@link chatNameSchema} accepts it. */
export const chatNameProblem = (name: string): 'tooShort' | 'tooLong' | undefined => {
  const result = chatNameSchema.safeParse(name);
  if (result.success) return undefined;
  return result.error.issues.some((issue) => issue.code === 'too_big') ? 'tooLong' : 'tooShort';
};
