import { chatError } from '@/features/chat/api/chat-errors';
import { rateLimit } from '@/trpc/middleware/rate-limit';

/**
 * For the procedures that hide or close a chat or remove somebody from one. Far above what a
 * person taps; it keeps a probe of their `invariantError` refusals from flooding the warn level.
 */
export const chatChangeLimit = rateLimit({
  name: 'chat.changeChat',
  limit: 60,
  windowMs: 60 * 1000,
  refuse: () => chatError('TOO_MANY_REQUESTS', 'tooManyChanges'),
});
