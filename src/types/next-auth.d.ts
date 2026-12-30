import type { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    user: {
      uuid?: string | undefined;
      cevi_db_uuid?: number | undefined;
      group_ids?: number[] | undefined;
      /** Unix seconds of the last time the groups were read from Cevi.DB. */
      groups_synced_at?: number | undefined;
      /** Unix seconds of the login with Cevi.DB, see `admin-rights-lifetime.ts`. */
      signed_in_at?: number | undefined;
      /** Whether `group_ids` lacks groups whose rights a new login would give back. */
      admin_rights_expired?: boolean | undefined;
      nickname?: string | null | undefined;
      firstName?: string | undefined;
      lastName?: string | undefined;
    } & DefaultSession['user'];
  }

  interface User {
    uuid?: string | undefined;
    cevi_db_uuid?: number | undefined;
    group_ids?: number[] | undefined;
    groups_synced_at?: number | undefined;
    nickname?: string | null | undefined;
    firstName?: string | undefined;
    lastName?: string | undefined;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    access_token?: string | undefined;
    refresh_token?: string | undefined;
    expires_at?: number | undefined;
    /** Random id of this sign-in, kept across refreshes, so logs tell one device from another. */
    session_id?: string | undefined;
    /** Unix seconds of the sign-in or refresh that issued the current refresh token. */
    refreshed_at?: number | undefined;
    /**
     * Unix seconds of the login with Cevi.DB. A refresh keeps it, so it says how long ago the
     * person last logged in, see `admin-rights-lifetime.ts`.
     */
    signed_in_at?: number | undefined;
    uuid?: string | undefined;
    cevi_db_uuid?: number | undefined;
    group_ids?: number[] | undefined;
    groups_synced_at?: number | undefined;
    /** Unix seconds of the last time the user asked for their groups, whether it worked or not. */
    sync_requested_at?: number | undefined;
    nickname?: string | null | undefined;
    firstName?: string | undefined;
    lastName?: string | undefined;
    email?: string | undefined;
    name?: string | undefined;
  }
}
