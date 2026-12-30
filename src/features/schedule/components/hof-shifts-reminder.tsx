'use client';

import { Button } from '@/components/ui/buttons/button';
import type { HofShiftDay } from '@/features/schedule/api/hof-shift-overview';
import { dayLabel, fill, hofShiftsTexts } from '@/features/schedule/components/hof-shifts-texts';
import { openSlotsOf } from '@/features/schedule/utils/hof-shift-days';
import type { Locale } from '@/types/types';
import { Check, Share2 } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

/** The message to the Hof: the days still short, and where to enrol. */
const reminderText = (locale: Locale, hofName: string, days: HofShiftDay[]): string =>
  [
    fill(hofShiftsTexts.remindIntro[locale], { hof: hofName }),
    ...days
      .filter((day) => openSlotsOf(day) > 0)
      .map(
        (day) =>
          `– ${fill(hofShiftsTexts.remindLine[locale], {
            day: dayLabel(locale, day.day),
            n: openSlotsOf(day),
          })}`,
      ),
    hofShiftsTexts.remindOutro[locale],
    `${globalThis.location.origin}/app/helper-portal`,
  ].join('\n');

/**
 * Shares the open days with the Hof, since the AVP asks people and does not enrol them. Where
 * the browser cannot share, the message is copied.
 */
export const HofReminderButton: React.FC<{
  hofName: string;
  days: HofShiftDay[];
  label: string;
  variant: 'primary' | 'outlined';
  locale: Locale;
}> = ({ hofName, days, label, variant, locale }) => {
  const [copied, setCopied] = useState(false);

  const remind = async (): Promise<void> => {
    const text = reminderText(locale, hofName, days);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text });
      } catch {
        // dismissing the share sheet rejects like a failure; there is nothing left to do
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Button variant={variant} size="touch" className="w-full" onClick={() => void remind()}>
      {copied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
      {copied ? hofShiftsTexts.copied[locale] : label}
    </Button>
  );
};
