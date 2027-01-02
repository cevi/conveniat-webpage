import type { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    user: {
      uuid?: string | undefined;
      cevi_db_uuid?: number | undefined;
      /**
       * The groups the session acts with: without admin mode none that needs it, see
       * `admin-mode-groups.ts`.
       */
      group_ids?: number[] | undefined;
      /**
       * Every Cevi.DB group the person is in, for who belongs to a group. Rights come from the role
       * checks in `roles.ts`, which read from it only the roles that need no admin mode. A session
       * restored from before it existed lacks it; fall back to `group_ids`.
       */
      member_group_ids?: number[] | undefined;
      /** Unix seconds when admin mode ends at the latest; missing without admin mode. */
      admin_mode_until?: number | undefined;
      /** Unix seconds of the last time the groups were read from Cevi.DB. */
      groups_synced_at?: number | undefined;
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
     * The `AdminSession` the login of this token opened, see `src/features/next-auth/admin-mode`.
     * It counts only while that session is open; never sent to the browser.
     */
    admin_session_id?: string | undefined;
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
