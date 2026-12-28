import type { User } from '@/features/payload-cms/payload-types';
import { formatUserFullName } from '@/utils/format-user-name';

/** The title of a user without a name. */
export const UNNAMED_USER = 'Unnamed User';

type NamedUser = Partial<Pick<User, 'fullName' | 'nickname'>>;

/**
 * The title of a user in the admin panel, in pickers, lists and links. Everyone who reads names
 * sees it, so it holds the name and nothing else.
 */
export const toDisplayName = ({ fullName, nickname }: NamedUser): string => {
  const name = formatUserFullName(fullName, nickname);
  return name === '' ? UNNAMED_USER : name;
};

/** The name with the email, to tell two people of the same name apart. Only for full admins. */
export const toNameWithEmail = (user: NamedUser & Partial<Pick<User, 'email'>>): string =>
  user.email === undefined || user.email === ''
    ? toDisplayName(user)
    : `${toDisplayName(user)} (${user.email})`;
