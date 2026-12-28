import { toast } from '@/components/ui/toast';
import { forumChangeFailedText, forumErrorTexts } from '@/lib/forum-error-texts';
import type { Locale } from '@/types/types';
import { userErrorMessage } from '@/utils/user-error-message';

/**
 * Tells the user why a change in the forum failed, in the language of the page. For an action
 * without a place of its own for an error, like a bell; a sheet shows the error inside, because a
 * toast appears behind it.
 */
export const toastForumError = (error: unknown, locale: Locale): void => {
  toast.error(userErrorMessage(error, locale, forumErrorTexts, forumChangeFailedText));
};
