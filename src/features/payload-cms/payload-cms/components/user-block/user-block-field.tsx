import { findUserBlock } from '@/features/next-auth/user-blocks/user-blocks';
import { isFullAdminUser } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { UserBlockPanel } from '@/features/payload-cms/payload-cms/components/user-block/user-block-panel';
import {
  neverLoggedInText,
  ownAccountText,
} from '@/features/payload-cms/payload-cms/components/user-block/user-block-texts';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { toDisplayName } from '@/features/payload-cms/payload-cms/utils/user-display-name';
import type { User } from '@/features/payload-cms/payload-types';
import type { UIFieldServerProps } from 'payload';
import type React from 'react';

/** The `ui` field on the user that says whether a full admin blocked them, for full admins only. */
const UserBlockField: React.FC<UIFieldServerProps> = async ({ data, id, i18n, user }) => {
  if (id === undefined || !isFullAdminUser(user)) return <></>;
  const locale = getAdminLocale(i18n);
  const person = data as Partial<User>;
  const ceviDatabaseId = person.cevi_db_uuid;

  let notBlockable: string | undefined;
  if (typeof ceviDatabaseId !== 'number') notBlockable = neverLoggedInText[locale];
  else if (String(id) === String(user.id)) notBlockable = ownAccountText[locale];

  const block =
    typeof ceviDatabaseId === 'number' ? await findUserBlock(ceviDatabaseId) : undefined;

  return (
    <UserBlockPanel
      userId={String(id)}
      name={toDisplayName(person)}
      initialBlock={
        block
          ? {
              ceviDbUuid: block.ceviDbUuid,
              reason: block.reason,
              createdAt: block.createdAt,
              blockedByName: block.blockedByName,
            }
          : undefined
      }
      notBlockable={notBlockable}
      locale={locale}
    />
  );
};

export default UserBlockField;
