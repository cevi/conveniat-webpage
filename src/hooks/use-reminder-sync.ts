'use client';

import { useStoredRows } from '@/hooks/use-stored-rows';
import { useUserId } from '@/hooks/use-user-id';
import {
  reminderChangeKey,
  reminderChangesCollection,
  type ReminderChange,
} from '@/lib/tanstack-db';
import { useTRPC } from '@/trpc/client';
import { useCallback } from 'react';

import { useMutation, useQueryClient } from '@tanstack/react-query';

interface ReminderSync {
  /** changes with every reminder switched on this device, empty while none waits */
  pendingReminders: string;
  hasPendingReminders: () => boolean;
  /** Whether a reminder switched on for this entry has yet to reach the database. */
  isReminderWaiting: (entryId: string) => boolean;
  /** Sends what waits. Rejects when a change could not be sent; that one keeps waiting. */
  sendReminders: () => Promise<void>;
}

/**
 * Tells the database about the reminders switched on this device. When that happens is up to
 * `useStarSync`, which runs it together with the stars.
 */
export const useReminderSync = (): ReminderSync => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const userId = useUserId();
  const rows = useStoredRows(reminderChangesCollection);
  const { mutateAsync: setReminder } = useMutation(
    trpc.schedule.reminders.setReminder.mutationOptions(),
  );

  const ownChanges = useCallback(
    (): ReminderChange[] =>
      [...reminderChangesCollection.state.values()].filter((row) => row.userId === userId),
    [userId],
  );

  const send = useCallback(
    async (change: ReminderChange): Promise<void> => {
      const { entryId, entryKind, enabled, changedAt } = change;
      const saved = await setReminder({ entryId, entryKind, enabled });
      // an answer asked for before the change would switch the button back
      await queryClient.cancelQueries(trpc.schedule.reminders.getReminders.pathFilter());
      queryClient.setQueryData(trpc.schedule.reminders.getReminders.queryKey(), (current) => [
        // restored from IndexedDB, so it may hold what an older version left
        ...(Array.isArray(current) ? current : []).filter((state) => state.entryId !== entryId),
        saved,
      ]);
      // switched again while the request was out: the next sync carries it
      const key = reminderChangeKey(change);
      if (reminderChangesCollection.get(key)?.changedAt === changedAt) {
        reminderChangesCollection.delete(key);
      }
    },
    [queryClient, setReminder, trpc],
  );

  const sendReminders = useCallback(async (): Promise<void> => {
    await reminderChangesCollection.stateWhenReady();
    const changes = ownChanges();
    if (changes.length === 0) return;
    // started together, they leave as one request
    const results = await Promise.allSettled(changes.map((change) => send(change)));
    void queryClient.invalidateQueries(trpc.schedule.reminders.getReminders.pathFilter());
    const failed = results.find((result) => result.status === 'rejected');
    if (failed !== undefined) throw failed.reason;
  }, [ownChanges, queryClient, send, trpc]);

  return {
    pendingReminders: rows
      .filter((row) => row.userId === userId)
      .map((row) => `${row.entryId}:${String(row.changedAt)}`)
      .join(','),
    hasPendingReminders: useCallback(() => ownChanges().length > 0, [ownChanges]),
    isReminderWaiting: useCallback(
      (entryId) => ownChanges().some((change) => change.enabled && change.entryId === entryId),
      [ownChanges],
    ),
    sendReminders,
  };
};
