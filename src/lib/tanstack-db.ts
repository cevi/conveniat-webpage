import { createCollection, localStorageCollectionOptions } from '@tanstack/react-db';
import { z } from 'zod';

/**
 * Define the schema for a starred event.
 *
 * A row is what this device knows about one star, see `@/lib/star-sync`. `starred: false` is a
 * removal the database has not heard of yet, kept so the next sync can tell it. `synced` marks a
 * row the database confirmed; rows stored before either field existed have neither, and read as
 * a star that still has to be sent.
 */
const starSchema = z.object({
  id: z.string(),
  /** When the star was last changed on this device, also how a sync recognises its own rows. */
  starredAt: z.number(),
  starred: z.boolean().optional(),
  synced: z.boolean().optional(),
});

/**
 * Initialize the local TanStack DB collection for stars.
 * Uses localStorage for persistence across sessions.
 */
export const starsCollection = createCollection(
  localStorageCollectionOptions({
    id: 'stars',
    storageKey: 'tanstack-db-stars',
    getKey: (item) => item.id,
    schema: starSchema,
  }),
);

// Type helper for the stars table
export type StarRecord = z.infer<typeof starSchema>;

/**
 * Stars or unstars an entry on this device and marks the row for the next sync, which tells the
 * database. An unstarred row stays as a removal until then, so it cannot come back from there.
 *
 * @param id - The id of the starred entry.
 * @param starred - Whether the entry is starred now.
 */
export const setLocalStar = (id: string, starred: boolean): void => {
  const starredAt = Date.now();
  if (starsCollection.has(id)) {
    starsCollection.update(id, (draft) => {
      draft.starred = starred;
      draft.starredAt = starredAt;
      draft.synced = false;
    });
    return;
  }
  starsCollection.insert({ id, starredAt, starred, synced: false });
};

/**
 * A reminder switched on this device that the database has not heard of yet. The row goes once it
 * has, so the reminders of the database count for everything without one.
 */
const reminderChangeSchema = z.object({
  entryId: z.string(),
  entryKind: z.enum(['program', 'shift']),
  enabled: z.boolean(),
  /** Who switched it: an expired session keeps the row, and somebody else may log in after it. */
  userId: z.string(),
  /** When it was last switched, also how a sync recognises the change it sent. */
  changedAt: z.number(),
});

export type ReminderChange = z.infer<typeof reminderChangeSchema>;

/** The key of a reminder change: two people sharing a phone each keep their own choice. */
export const reminderChangeKey = ({
  userId,
  entryId,
}: Pick<ReminderChange, 'userId' | 'entryId'>): string => `${userId}:${entryId}`;

/**
 * Initialize the local TanStack DB collection for reminder changes that wait to be sent, see
 * `@/hooks/use-reminder-sync`.
 */
export const reminderChangesCollection = createCollection(
  localStorageCollectionOptions({
    id: 'reminder-changes',
    storageKey: 'tanstack-db-reminder-changes',
    getKey: (item) => reminderChangeKey(item),
    schema: reminderChangeSchema,
  }),
);

/**
 * Switches the reminder of an entry on this device and leaves it for the next sync. One change is
 * kept per person and entry, the last one.
 */
export const setLocalReminder = (change: Omit<ReminderChange, 'changedAt'>): void => {
  const row: ReminderChange = { ...change, changedAt: Date.now() };
  const key = reminderChangeKey(row);
  if (reminderChangesCollection.has(key)) {
    reminderChangesCollection.update(key, (draft) => {
      Object.assign(draft, row);
    });
    return;
  }
  reminderChangesCollection.insert(row);
};

/**
 * Schema for user preferences
 */
const userPreferenceSchema = z.object({
  key: z.string(),
  value: z.any(),
});

/**
 * Initialize the local TanStack DB collection for user preferences. Read and write it through
 * `@/lib/preferences`, which knows what each key holds.
 *
 * Loaded eagerly and never collected. A collection only reads localStorage once something
 * subscribes, and preferences are read with `get()`, which does not subscribe: after an app
 * restart every preference read as unset, and the first write replaced all stored ones with
 * itself.
 */
export const userPreferencesCollection = createCollection({
  ...localStorageCollectionOptions({
    id: 'user-preferences',
    storageKey: 'tanstack-db-user-preferences',
    getKey: (item) => item.key,
    schema: userPreferenceSchema,
  }),
  startSync: true,
  gcTime: 0,
});

export type UserPreferenceRecord = z.infer<typeof userPreferenceSchema>;
