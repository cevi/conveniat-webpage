'use client';

import { useSession } from 'next-auth/react';

/** The id of the logged-in user, known offline too; `undefined` for a visitor. */
export const useUserId = (): string | undefined => {
  const { data } = useSession();
  return data?.user.uuid;
};
