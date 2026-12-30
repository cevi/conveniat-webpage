'use client';
import { useUserId } from '@/hooks/use-user-id';
import { isStarredRow } from '@/lib/star-sync';
import {
  reminderChangeKey,
  reminderChangesCollection,
  setLocalReminder,
  setLocalStar,
  starsCollection,
} from '@/lib/tanstack-db';
import type { RouterOutputs } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import { useCallback, useSyncExternalStore } from 'react';

import { useQuery } from '@tanstack/react-query';

export type ReminderEntryKind = 'program' | 'shift';

type ReminderStates = RouterOutputs['schedule']['reminders']['getReminders'];

/**
 * The reminder states of a persisted query, without whatever an older version left in it. The
 * blob restored from IndexedDB is not checked against the current type.
 */
const statesOf = (value: unknown): ReminderStates =>
  Array.isArray(value)
    ? (value as unknown[]).filter(
        (candidate): candidate is ReminderStates[number] =>
          typeof candidate === 'object' &&
          candidate !== null &&
          typeof (candidate as { entryId?: unknown }).entryId === 'string',
      )
    : [];

const subscribeToReminderChanges = (onChange: () => void): (() => void) => {
  const subscription = reminderChangesCollection.subscribeChanges(() => onChange());
  return () => subscription.unsubscribe();
};

/** The server knows of no change, so the first render in the browser does not either. */
const getNoChange = (): undefined => undefined;

interface UseReminderResult {
  /** only a logged-in user can be reminded; for anybody else the button stays away */
  canRemind: boolean;
  /** a push comes before it and at its start */
  isOn: boolean;
  /** the user is enrolled, so it reminds without being asked */
  isAutomatic: boolean;
  /** `false` once it is known that no device of the user receives pushes */
  hasPushDevice: boolean | undefined;
  /** the user turned all reminders off in Einstellungen */
  areRemindersOff: boolean;
  setReminder: (enabled: boolean) => void;
}

/**
 * The reminder of one entry, the slot of a block or a shift: whether it is on, and the way to
 * switch it. Switching it on stars a block as well.
 *
 * A switch counts at once and needs no connection: it is stored on the device, and
 * `useStarSync` tells the server as soon as it can.
 *
 * The reminders come from the persisted query cache, which may hold the shape of an older
 * version, so every field is read as if it could be missing.
 */
export const useReminder = (entryId: string, entryKind: ReminderEntryKind): UseReminderResult => {
  const trpc = useTRPC();
  const userId = useUserId();
  const canRemind = userId !== undefined;

  const { data: reminders } = useQuery(
    trpc.schedule.reminders.getReminders.queryOptions(undefined, {
      enabled: canRemind,
      staleTime: 1000 * 60 * 5,
    }),
  );
  const { data: settings } = useQuery(
    trpc.schedule.reminders.getReminderSettings.queryOptions(undefined, {
      enabled: canRemind,
      staleTime: 1000 * 60 * 5,
    }),
  );

  const { data: pushSwitches } = useQuery(
    trpc.pushSwitches.getPushSwitches.queryOptions(undefined, {
      enabled: canRemind,
      staleTime: 1000 * 60 * 5,
    }),
  );

  const state = statesOf(reminders).find((candidate) => candidate.entryId === entryId);

  // Switched here and not sent yet: it counts already, whatever the database still says.
  const getSwitched = useCallback(
    () =>
      userId === undefined
        ? undefined
        : reminderChangesCollection.get(reminderChangeKey({ userId, entryId }))?.enabled,
    [entryId, userId],
  );
  const switched = useSyncExternalStore(subscribeToReminderChanges, getSwitched, getNoChange);

  const setReminder = useCallback(
    (enabled: boolean) => {
      if (userId === undefined) return;
      setLocalReminder({ entryId, entryKind, enabled, userId });
      const star = starsCollection.get(entryId);
      if (enabled && entryKind === 'program' && (star === undefined || !isStarredRow(star))) {
        setLocalStar(entryId, true);
      }
    },
    [entryId, entryKind, userId],
  );

  return {
    canRemind,
    isOn: switched ?? state?.isOn === true,
    isAutomatic: state?.isAutomatic === true,
    hasPushDevice:
      typeof settings?.hasPushDevice === 'boolean' ? settings.hasPushDevice : undefined,
    areRemindersOff: pushSwitches?.reminders === false,
    setReminder,
  };
};
