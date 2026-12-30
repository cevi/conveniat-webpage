'use client';

import type { CourseStatusShared } from '@/features/schedule/api/get-course-statuses';
import { chunkCourseIds } from '@/lib/course-status-chunks';
import { useTRPC } from '@/trpc/client';
import type { QueryAvailability } from '@/utils/query-availability';
import { queryAvailability } from '@/utils/query-availability';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { createContext, useContext, useEffect, useSyncExternalStore } from 'react';

/**
 * Status for a single course: the shared answer of getCourseStatuses, plus the one field
 * that belongs to the viewer.
 */
export interface CourseStatus extends CourseStatusShared {
  /**
   * Whether the logged-in user is enrolled. The server answer no longer carries it (#2545):
   * the provider computes it from `getMyEnrollments`.
   */
  isEnrolled: boolean;
}

interface ScheduleStatusState {
  statusMap: Record<string, CourseStatus>;
  /** the user's own enrolments, known also where the status of a course is not */
  enrolledIds: ReadonlySet<string>;
  /** why a course has no status; `ready` when the server answered without it */
  availability: QueryAvailability;
  isOnline: boolean;
}

/**
 * Simple subscription-based store to avoid re-render storms.
 */
class ScheduleStatusStore {
  private state: ScheduleStatusState;
  private listeners = new Set<() => void>();

  constructor(initialState: ScheduleStatusState) {
    this.state = initialState;
  }

  getState = (): ScheduleStatusState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  setState(newState: ScheduleStatusState): void {
    // Simple shallow comparison to avoid unnecessary updates if possible,
    // though trpc usually returns fresh objects.
    if (
      this.state.statusMap === newState.statusMap &&
      this.state.enrolledIds === newState.enrolledIds &&
      this.state.availability === newState.availability &&
      this.state.isOnline === newState.isOnline
    ) {
      return;
    }
    this.state = newState;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

const ScheduleStatusContext = createContext<ScheduleStatusStore | undefined>(undefined);

interface ScheduleStatusProviderProperties {
  courseIds: string[];
  isOnline: boolean;
  children: React.ReactNode;
}

/** How long the enrolment counts on screen may be old while the screen stays open. */
const STATUS_REFRESH_INTERVAL = 5 * 60 * 1000;

/**
 * How soon to ask again after a failure that left nothing to show. A server that answers again
 * sends no event the way a returning connection does.
 */
const FAILED_RETRY_INTERVAL = 30 * 1000;

/**
 * Provider that fetches course statuses in bulk and distributes them via a subscription store.
 * This prevents all children from re-rendering when only one course status changes.
 */
export const ScheduleStatusProvider: React.FC<ScheduleStatusProviderProperties> = ({
  courseIds,
  isOnline,
  children,
}) => {
  const chunks = React.useMemo(() => chunkCourseIds(courseIds), [courseIds]);

  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const queryResults = useQueries({
    queries: chunks.map((chunk) =>
      trpc.schedule.getCourseStatuses.queryOptions(
        { courseIds: chunk },
        {
          staleTime: STATUS_REFRESH_INTERVAL,
          gcTime: 24 * 60 * 60 * 1000, // 24 hours - keep in cache for offline
          // Other people's enrolments reach no mutation of this client, so the counts only
          // change when we ask. The Programm stays mounted in a hidden Activity for as long as
          // the app lives, and the cache is restored from IndexedDB with its old timestamp, so
          // without these a count could stay hours old. Ask whenever the screen opens or the
          // app comes back, and every five minutes while it is in front; `networkMode:
          // 'online'` keeps the cached counts offline.
          refetchOnMount: 'always',
          refetchOnWindowFocus: true,
          refetchInterval: (query) =>
            query.state.data === undefined ? FAILED_RETRY_INTERVAL : STATUS_REFRESH_INTERVAL,
        },
      ),
    ),
  });

  // The bulk answer is the same for every user now (#2545), so `isEnrolled` comes from the
  // own enrolments instead. The rows read the same query for their enrolled badge, so the
  // two share the one request.
  const enrollmentsQuery = useQuery(
    trpc.schedule.getMyEnrollments.queryOptions(undefined, {
      staleTime: 1000 * 60 * 5,
      refetchInterval: (query) => (query.state.data === undefined ? FAILED_RETRY_INTERVAL : false),
    }),
  );
  const { data: myEnrollments } = enrollmentsQuery;

  const availability =
    [...queryResults, enrollmentsQuery]
      .map((query) => queryAvailability(query))
      .find((state) => state !== 'ready') ?? 'ready';

  const enrolledIds = React.useMemo(() => {
    const raw = myEnrollments as unknown;
    return new Set(Array.isArray(raw) ? (raw as string[]) : []);
  }, [myEnrollments]);

  const data = React.useMemo(() => {
    const combined: Record<string, CourseStatus> = {};
    // without the own enrolments a status would claim that the user is not enrolled
    if (myEnrollments === undefined) return combined;

    const shared: Record<string, CourseStatusShared> = {};
    if (queryResults.some((query) => query.data === undefined)) {
      // The offline download and the days of the Programm ask for the same courses in other
      // groups, each cached under its own key. The newest of those answers fills the gap.
      const cachedAnswers = queryClient
        .getQueryCache()
        .findAll(trpc.schedule.getCourseStatuses.pathFilter())
        .toSorted((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
      for (const query of cachedAnswers) Object.assign(shared, query.state.data);
    }
    for (const query of queryResults) {
      if (query.data) Object.assign(shared, query.data);
    }
    // A blob restored from IndexedDB may still carry the `isEnrolled` the server used to
    // send; the computed value overwrites it, and the fresh answer simply gains the field.
    for (const [courseId, status] of Object.entries(shared)) {
      combined[courseId] = { ...status, isEnrolled: enrolledIds.has(courseId) };
    }
    return combined;
  }, [queryResults, myEnrollments, enrolledIds, queryClient, trpc]);

  // Initialize the store once. We use useState with a factory function to ensure
  // it's created only once and is stable across re-renders.
  // eslint-disable-next-line react-naming-convention/use-state
  const [store] = React.useState(
    () =>
      new ScheduleStatusStore({
        statusMap: data,
        enrolledIds,
        availability,
        isOnline,
      }),
  );

  // Update the store when data/loading/online state changes.
  // This will notify all subscribers.
  useEffect(() => {
    store.setState({
      statusMap: data,
      enrolledIds,
      availability,
      isOnline,
    });
  }, [data, enrolledIds, availability, isOnline, store]);

  return <ScheduleStatusContext.Provider value={store}>{children}</ScheduleStatusContext.Provider>;
};

/**
 * Hook to get the status for a specific course ID.
 * Uses useSyncExternalStore to subscribe to only the state it needs.
 */
export const useCourseStatus = (
  courseId: string,
): {
  status: CourseStatus | undefined;
  /** Whether the user is enrolled, as far as this device knows; true also without a status. */
  isEnrolled: boolean;
  /** Without a status: whether it is still loading, or why it is missing. */
  availability: QueryAvailability;
  isOnline: boolean;
} => {
  const store = useContext(ScheduleStatusContext);

  if (!store) {
    throw new Error('useCourseStatus must be used within a ScheduleStatusProvider');
  }

  // We subscribe to the whole state but pick the relevant parts.
  // useSyncExternalStore handles the comparison and triggers re-render only if
  // the returned value (selected part) changes.
  const status = useSyncExternalStore(store.subscribe, () => store.getState().statusMap[courseId]);
  const isEnrolled = useSyncExternalStore(store.subscribe, () =>
    store.getState().enrolledIds.has(courseId),
  );
  const availability = useSyncExternalStore(store.subscribe, () => store.getState().availability);
  const isOnline = useSyncExternalStore(store.subscribe, () => store.getState().isOnline);

  return {
    status,
    isEnrolled,
    availability,
    isOnline,
  };
};
