'use client';

import { Button } from '@/components/ui/buttons/button';
import { reminderLabels } from '@/features/schedule/constants/reminder-labels';
import type { ReminderEntryKind } from '@/features/schedule/hooks/use-reminder';
import { useReminder } from '@/features/schedule/hooks/use-reminder';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Bell, BellRing } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

/**
 * "Erinnern": a push some minutes before the entry and one at its start, as Einstellungen say.
 * On for whatever the user is enrolled in, and switchable per entry. Absent for a visitor who
 * is not logged in, who has no device to push to.
 */
export const ReminderButton: React.FC<{
  entryId: string;
  entryKind: ReminderEntryKind;
  locale: Locale;
  className?: string;
}> = ({ entryId, entryKind, locale, className }) => {
  const { canRemind, isOn, setReminder } = useReminder(entryId, entryKind);
  if (!canRemind) return <></>;

  const Icon = isOn ? BellRing : Bell;
  return (
    <Button
      type="button"
      variant="outlined"
      size="touch"
      aria-pressed={isOn}
      onClick={() => setReminder(!isOn)}
      className={className}
    >
      <Icon className={cn(isOn && 'fill-current')} aria-hidden="true" />
      {isOn ? reminderLabels.reminderOn[locale] : reminderLabels.remind[locale]}
    </Button>
  );
};

/**
 * What a reminder needs to arrive, said under the button: a device that receives pushes, and
 * reminders on in Einstellungen. Shows nothing while all is well.
 */
export const ReminderHint: React.FC<{
  entryId: string;
  entryKind: ReminderEntryKind;
  locale: Locale;
}> = ({ entryId, entryKind, locale }) => {
  const { canRemind, isOn, hasPushDevice, areRemindersOff } = useReminder(entryId, entryKind);
  if (!canRemind || !isOn || (hasPushDevice !== false && !areRemindersOff)) return <></>;
  return (
    <p className="text-[13px] leading-[18px] text-green-700">
      {(hasPushDevice === false ? reminderLabels.pushOff : reminderLabels.remindersOff)[locale]}{' '}
      <Link href="/app/settings/push" className="text-conveniat-green font-semibold underline">
        {reminderLabels.pushOffLink[locale]}
      </Link>
    </p>
  );
};
