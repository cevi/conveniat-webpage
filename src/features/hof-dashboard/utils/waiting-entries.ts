import type {
  HofDashboardEntry,
  HofDashboardForm,
} from '@/features/hof-dashboard/api/hof-dashboard-data';

/** Whether a submission waits for the Ressort's answer. */
export const isWaiting = ({ status }: Pick<HofDashboardEntry, 'status'>): boolean =>
  status === 'submitted' || status === 'inReview';

/** What of a form waits for the Ressort: of versions the newest, of entries each of them. */
export const waitingEntries = ({
  mode,
  entries,
}: Pick<HofDashboardForm, 'mode' | 'entries'>): HofDashboardEntry[] =>
  (mode === 'versions' ? entries.slice(0, 1) : entries).filter((entry) => isWaiting(entry));
