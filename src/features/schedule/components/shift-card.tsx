'use client';

import { CancelledPill } from '@/components/ui/cancelled-pill';
import type { HelperShiftFrontendType } from '@/features/schedule/api/get-helper-shifts';
import {
  ScheduleTimelineItem,
  TimelineTimes,
} from '@/features/schedule/components/schedule-timeline-item';
import { localizedPast, ShiftCapacity } from '@/features/schedule/components/shift-capacity';
import { ShiftEnrollmentAction } from '@/features/schedule/components/shift-enrollment-action';
import { programmeLabels, scheduleLabels } from '@/features/schedule/constants/schedule-labels';
import { useShiftStatus } from '@/features/schedule/hooks/use-shift-status';
import { getCategoryAccent } from '@/features/schedule/utils/category-utils';
import { resolveLocation } from '@/features/schedule/utils/location-utils';
import { slotOf } from '@/features/schedule/utils/programme-utils';
import { formatDuration } from '@/features/schedule/utils/time-utils';
import { isShiftOver } from '@/features/schedule/utils/unenrollment-deadline';
import type { Locale } from '@/types/types';
import { isCancelled } from '@/utils/cancelled-entry';
import { cn } from '@/utils/tailwindcss-override';
import { Check, Clock, MapPin } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type React from 'react';

/**
 * One shift in the helper portal feed, as a stop on the day's timeline like a block of the
 * programme: the start in the time column, the card with what, until when, where and how full.
 *
 * Everything that is a second step (the full description, who else is enrolled, contacting an
 * organiser) lives behind a tap, on the shift's own page.
 */
export const ShiftCard: React.FC<{
  shift: HelperShiftFrontendType;
  locale: Locale;
}> = ({ shift, locale }) => {
  const pathname = usePathname();
  const searchParameters = useSearchParams();

  // shares its cache entry with the enrolment control below and with the detail page
  const { status } = useShiftStatus(shift.id);

  /**
   * A shift that has already finished is kept in the list - a helper still wants to find the one
   * they did this morning - but it stops competing with the shifts that still need people.
   */
  const isPast = isShiftOver(shift.timeslot);
  const isEnrolled = status?.isEnrolled ?? false;
  const isOff = isCancelled(shift);

  /**
   * The venue, without the directions.
   *
   * "Küchenzelt, hinterer Eingang" truncated mid-word on a phone and lost the part that matters.
   * Everything after the first comma is detail for the moment a helper is walking there, which is
   * the detail page's job - the feed only has to say which corner of the camp this is.
   */
  const shortMeetingPoint =
    shift.meetingPoint === undefined || shift.meetingPoint === ''
      ? undefined
      : (shift.meetingPoint.split(',')[0]?.trim() ?? shift.meetingPoint);
  const place = shortMeetingPoint ?? resolveLocation(shift.location)?.title;

  const accent = getCategoryAccent(shift.category);
  const [start = shift.timeslot.time, end = ''] = shift.timeslot.time.split(' - ');
  const slot = slotOf(shift);

  /**
   * The detail lives at `?id=`, the way the programme detail does.
   *
   * A URL rather than component state, so the phone's back gesture closes it, the day the helper
   * was looking at survives the trip, and a link to a shift is something that can be sent.
   */
  const parameters = new URLSearchParams(searchParameters.toString());
  parameters.set('id', shift.id);
  const href = `${pathname}?${parameters.toString()}`;

  const hasCapacity = !isOff && status?.maxParticipants !== undefined && status.maxParticipants > 0;
  // a shift that is over or cancelled takes nobody in and lets nobody out any more
  const hasEnrolment = shift.enable_enrolment === true && !isPast && !isOff;

  return (
    <ScheduleTimelineItem
      isPast={isPast}
      time={<TimelineTimes start={start} isBlock isCancelled={isOff} />}
      node={
        <span
          className={cn('ring-page h-3 w-3 rounded-full ring-2', accent.bar)}
          aria-hidden="true"
        />
      }
    >
      <div
        className={cn(
          // the link fills the card, which clips it: the card shows its focus
          'has-[>a:focus-visible]:focus-surface mb-3.5 overflow-hidden rounded-[14px] border',
          isPast ? 'bg-quiet border-transparent' : 'border-line bg-white',
        )}
      >
        <Link href={href} className="block px-3.5 py-3 focus-visible:outline-none">
          {/* the pill sits on the line above the title, which keeps its full width on a phone */}
          {(accent.label !== '' || isEnrolled) && (
            <div className="flex min-h-6 items-center justify-between gap-2">
              <span className={cn('text-xs font-semibold', accent.text)}>{accent.label}</span>
              {isEnrolled && (
                <span className="border-tint-line bg-tint text-conveniat-green inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-xs font-semibold">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {scheduleLabels.enrolledBadge[locale]}
                </span>
              )}
            </div>
          )}
          <h3
            className={cn(
              'mt-0.5 flex items-center gap-1.5 text-[17px] leading-[22px] font-[650] text-green-900',
              isOff && 'text-green-700',
            )}
          >
            <span className={cn('truncate', isOff && 'line-through')}>{shift.title}</span>
            {isOff && <CancelledPill locale={locale} />}
          </h3>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] leading-[18px] text-green-700">
            {slot !== undefined && slot.end > slot.start && (
              <span className="flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {programmeLabels.until[locale].replace('{{time}}', end)} ·{' '}
                {formatDuration(slot.end - slot.start)}
              </span>
            )}
            {place !== undefined && place !== '' && (
              <span className="flex min-w-0 items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{place}</span>
              </span>
            )}
          </p>
          {shift.description !== '' && (
            <p className="mt-1.5 line-clamp-2 text-[13px] leading-[18px] text-green-700">
              {shift.description}
            </p>
          )}
        </Link>

        {/*
          How full it is and the way in, under a line the way the programme card carries its
          enrolment. Outside the link, so enrolling never opens the detail page.
        */}
        {(hasCapacity || hasEnrolment || (isPast && !isOff)) && (
          <div className="border-line flex min-h-[60px] flex-wrap items-center gap-x-3 gap-y-2 border-t px-3.5 py-2">
            {hasCapacity ? (
              <ShiftCapacity status={status} locale={locale} isPast={isPast} className="flex-1" />
            ) : (
              isPast && (
                <span className="flex-1 text-[13px] leading-[18px] text-green-700">
                  {localizedPast[locale]}
                </span>
              )
            )}
            {/* the action's parts are items of this row, so a failure can wrap under it */}
            {hasEnrolment && (
              <ShiftEnrollmentAction
                shiftId={shift.id}
                enableEnrolment={shift.enable_enrolment}
                variant="card"
                shiftTitle={shift.title}
                shiftTimeslot={shift.timeslot}
                shiftMeetingPoint={shift.meetingPoint}
              />
            )}
          </div>
        )}
      </div>
    </ScheduleTimelineItem>
  );
};
