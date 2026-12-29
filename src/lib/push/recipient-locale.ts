import { enabledLocales } from '@/features/payload-cms/payload-cms/locales';
import type { Locale, PrismaClientOrTransaction } from '@/types/types';

/**
 * The language a person's pushes are written in: the one they last chose a reminder in, as
 * long as this deployment serves it, otherwise German. konekta serves no English, so a stored
 * `en` gets German there.
 */
export const pushLocaleOf = (stored: string | null | undefined): Locale =>
  enabledLocales.find((locale) => locale === stored) ?? 'de';

/**
 * Sorts the recipients of a push by `pushLocaleOf`, so each language gets one push with one
 * text. Someone without a user row yet reads German.
 */
export const groupRecipientsByPushLocale = async (
  prisma: PrismaClientOrTransaction,
  recipientIds: readonly string[],
): Promise<Map<Locale, string[]>> => {
  const users = await prisma.user.findMany({
    where: { uuid: { in: [...recipientIds] } },
    select: { uuid: true, reminderLocale: true },
  });
  const stored = new Map(users.map((user) => [user.uuid, user.reminderLocale]));

  const groups = new Map<Locale, string[]>();
  for (const recipientId of recipientIds) {
    const locale = pushLocaleOf(stored.get(recipientId));
    groups.set(locale, [...(groups.get(locale) ?? []), recipientId]);
  }
  return groups;
};
