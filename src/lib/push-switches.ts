/**
 * The switches in Einstellungen that say which pushes a person gets, one per kind. They belong
 * to the person and hold for all their devices; whether a device gets pushes at all is the
 * device's own switch. Without a stored choice all of them are on.
 *
 * `PushNotificationKind` is too coarse to decide by: a forum comment and a chat message are both
 * `CHAT`. So every push names the switch it obeys, see `PushOffSwitch`.
 */
export const PUSH_SWITCHES = ['announcements', 'chats', 'forum', 'reminders'] as const;

export type PushSwitch = (typeof PUSH_SWITCHES)[number];

/**
 * The switch that turns a push off, or `none` for one that has to arrive: an emergency, a
 * warning, or something its recipient is on duty for.
 */
export type PushOffSwitch = PushSwitch | 'none';

/** The column of the Postgres user each switch is stored in. */
export const PUSH_SWITCH_COLUMN = {
  announcements: 'pushAnnouncements',
  chats: 'pushChats',
  forum: 'pushForum',
  reminders: 'pushReminders',
} as const satisfies Record<PushSwitch, string>;
