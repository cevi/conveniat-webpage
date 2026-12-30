'use client';

import type {
  Course,
  Participant,
} from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-requests';
import {
  fetchHidesHof,
  fetchParticipants,
} from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-requests';
import type { CourseCollection } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-texts';
import { useCallback, useEffect, useState } from 'react';

/** Who is enrolled in an entry, and the way to read the list again after a change. */
export const useParticipants = (
  collection: CourseCollection,
  id: string,
): {
  /** Undefined until the list was read once. */
  participants: Participant[] | undefined;
  hidesHof: boolean;
  hasFailed: boolean;
  reload: () => Promise<void>;
} => {
  const [participants, setParticipants] = useState<Participant[]>();
  const [hidesHof, setHidesHof] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const reload = useCallback(async (): Promise<void> => {
    const course: Course = { collection, id };
    try {
      const [enrolled, isHofHidden] = await Promise.all([
        fetchParticipants(course),
        fetchHidesHof().catch(() => false),
      ]);
      setParticipants(enrolled);
      setHidesHof(isHofHidden);
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  }, [collection, id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  return { participants, hidesHof, hasFailed, reload };
};
