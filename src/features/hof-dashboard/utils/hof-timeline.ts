import type {
  HofDashboardDeadline,
  HofDashboardForm,
} from '@/features/hof-dashboard/api/hof-dashboard-data';
import {
  daysUntil,
  isOpen,
  type SubmissionProgress,
} from '@/features/hof-dashboard/utils/submission-progress';

export interface FormWithProgress {
  form: HofDashboardForm;
  progress: SubmissionProgress;
}

/** The forms that still ask something of the Hof and are due on the same day. */
export interface DueGroup {
  /** Missing for the forms without a due date. */
  deadline: string | undefined;
  daysLeft: number | undefined;
  forms: FormWithProgress[];
}

/** The open forms by the day they are due, soonest first, those without one last. */
export const groupByDeadline = (entries: readonly FormWithProgress[]): DueGroup[] => {
  const groups = new Map<number | undefined, DueGroup>();
  for (const entry of entries) {
    const { deadline, daysLeft } = entry.progress;
    if (!isOpen(entry.progress)) continue;
    const group = groups.get(daysLeft) ?? { deadline, daysLeft, forms: [] };
    group.forms.push(entry);
    groups.set(daysLeft, group);
  }
  return [...groups.values()].toSorted(
    (a, b) => (a.daysLeft ?? Number.MAX_VALUE) - (b.daysLeft ?? Number.MAX_VALUE),
  );
};

/** One day of the Hof's way to the camp. */
export interface TimelineDay {
  date: string;
  daysLeft: number;
  /** What the Hof handed in that day. */
  handedIn: FormWithProgress[];
  /** What is due that day and still open. */
  due: FormWithProgress[];
  /** What closed that day without the Hof. */
  closed: FormWithProgress[];
  /** The deadlines of the settings no open form of their area stands for. */
  milestones: { id: string; title: string }[];
}

/**
 * The Hof's way to the camp, day by day: what it handed in, today, what is due, and the
 * deadlines the editors set up. One that only repeats the due date of the forms of its area is
 * left out, and so is one that has passed.
 */
export const timelineOf = (
  entries: readonly FormWithProgress[],
  deadlines: readonly HofDashboardDeadline[],
  now: Date,
): TimelineDay[] => {
  const days = new Map<number, TimelineDay>();
  const dayOf = (date: string): TimelineDay => {
    const daysLeft = daysUntil(date, now);
    const day = days.get(daysLeft) ?? {
      date,
      daysLeft,
      handedIn: [],
      due: [],
      closed: [],
      milestones: [],
    };
    days.set(daysLeft, day);
    return day;
  };

  dayOf(now.toISOString());
  for (const entry of entries) {
    const { form, progress } = entry;
    const newest = form.entries[0];
    if (progress.state === 'done' && newest !== undefined) {
      dayOf(newest.submittedAt).handedIn.push(entry);
    } else if (progress.deadline !== undefined) {
      dayOf(progress.deadline)[progress.state === 'closed' ? 'closed' : 'due'].push(entry);
    }
  }
  for (const { id, date, title, area } of deadlines) {
    const daysLeft = daysUntil(date, now);
    if (daysLeft < 0) continue;
    // a form handed in is shown on that day, not on the day it was due
    const day = days.get(daysLeft);
    const repeats = [...(day?.due ?? []), ...(day?.closed ?? [])].some(
      ({ form }) => form.area === area,
    );
    if (!repeats) dayOf(date).milestones.push({ id, title });
  }
  return [...days.values()].toSorted((a, b) => a.daysLeft - b.daysLeft);
};
