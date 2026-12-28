import type { chatErrorTexts } from '@/lib/chat-error-texts';
import { errorReasonOf } from '@/utils/user-error-message';

const FINAL_REASONS: ReadonlySet<string> = new Set<keyof typeof chatErrorTexts>([
  'chatAlreadyClosed',
  'cannotCloseChat',
  'cannotHideAnnouncement',
  'cannotHideOpenEmergency',
  'cannotHideOpenSupport',
]);

/**
 * Whether the server refused to close or hide a chat for a reason that a second try would meet
 * again, so there is no point in offering one.
 */
export const isFinalRefusal = (error: unknown): boolean => {
  const refusal = errorReasonOf(error);
  return refusal !== undefined && FINAL_REASONS.has(refusal.reason);
};
