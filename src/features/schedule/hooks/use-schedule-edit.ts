'use client';
import { toast } from '@/components/ui/toast';
import { scheduleErrorTexts } from '@/features/schedule/error-texts';
import type { CourseStatus } from '@/features/schedule/types/course-status';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { userErrorMessage } from '@/utils/user-error-message';
import { useState } from 'react';

import { useMutation, useQueryClient } from '@tanstack/react-query';

const labels = {
  saveSuccess: {
    de: 'Erfolgreich gespeichert',
    en: 'Saved successfully',
    fr: 'Enregistré avec succès',
  },
  saveSuccessNotified: {
    de: 'Gespeichert. Der Push geht an {count} Personen.',
    en: 'Saved. The push goes to {count} people.',
    fr: 'Enregistré. Le push part à {count} personnes.',
  },
  saveSuccessNotifiedOne: {
    de: 'Gespeichert. Der Push geht an eine Person.',
    en: 'Saved. The push goes to one person.',
    fr: 'Enregistré. Le push part à une personne.',
  },
  notifyFailed: {
    de: 'Der neue Ort ist gespeichert, aber der Push konnte nicht gesendet werden.',
    en: 'The new place is saved, but the push could not be sent.',
    fr: 'Le nouveau lieu est enregistré, mais le push n’a pas pu être envoyé.',
  },
  saveFailed: {
    de: 'Die Änderungen konnten nicht gespeichert werden.',
    en: 'The changes could not be saved.',
    fr: 'Les modifications n’ont pas pu être enregistrées.',
  },
} satisfies Record<string, StaticTranslationString>;

const describeSaved = (notified: number, locale: Locale): string => {
  if (notified === 0) return labels.saveSuccess[locale];
  if (notified === 1) return labels.saveSuccessNotifiedOne[locale];
  return labels.saveSuccessNotified[locale].replace('{count}', String(notified));
};

export interface EditData {
  description: string;
  targetGroup: string;
  /** 0 is a block without a limit */
  maxParticipants: number;
  locationId: string | undefined;
}

/** A new place that is not saved yet, and whom it would be news to. */
export interface Relocation {
  /** the name of the new place */
  place: string;
  /** people with a reminder for the block, or enrolled in it */
  affected: number;
  /** those of them a push reaches */
  reached: number;
}

interface UseScheduleEditOptions {
  courseId: string;
  locale: Locale;
  courseStatus: CourseStatus | undefined;
  /** the name of a place on the camp map */
  placeTitleOf: (placeId: string) => string | undefined;
}

export interface UseScheduleEditReturn {
  /** the organiser has the block as the server stores it, which an edit starts from */
  canEdit: boolean;
  isEditing: boolean;
  editError: string | undefined;
  editData: EditData;
  isAdmin: boolean;
  isSaving: boolean;
  /** set while the organiser is asked whether to announce the new place */
  relocation: Relocation | undefined;
  handleStartEdit: () => void;
  handleCancelEdit: () => void;
  handleSave: () => void;
  handleRelocationAnswer: (notifyPeople: boolean) => void;
  handleRelocationClose: () => void;
  setEditData: React.Dispatch<React.SetStateAction<EditData>>;
}

type Editing = NonNullable<CourseStatus['editing']>;

/**
 * The edit of a block by its organisers: what they typed, and saving what differs from the state
 * the edit started with. A new place asks first whether the people of the block hear about it.
 */
export function useScheduleEdit({
  courseId,
  locale,
  courseStatus,
  placeTitleOf,
}: UseScheduleEditOptions): UseScheduleEditReturn {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  // the stored state the edit started from: a refetch while somebody types must not replace it
  const [started, setStarted] = useState<{ editing: Editing; data: EditData }>();
  const [editError, setEditError] = useState<string>();
  const [relocation, setRelocation] = useState<Relocation>();
  const [isAsking, setIsAsking] = useState(false);
  const [editData, setEditData] = useState<EditData>({
    description: '',
    targetGroup: '',
    maxParticipants: 0,
    locationId: undefined,
  });

  const fail = (error: unknown): void =>
    setEditError(userErrorMessage(error, locale, scheduleErrorTexts, labels.saveFailed));

  const updateCourse = useMutation(
    trpc.schedule.updateCourseDetails.mutationOptions({
      // without signal it fails at once and says so, as nothing would resume a waiting save
      networkMode: 'always',
      onSuccess: async ({ notified }) => {
        // Invalidate all related queries to trigger refetch
        await Promise.all([
          queryClient.invalidateQueries(trpc.schedule.getCourseStatus.queryFilter({ courseId })),
          queryClient.invalidateQueries(trpc.schedule.getById.queryFilter({ id: courseId })),
        ]);
        void queryClient.invalidateQueries(trpc.schedule.getScheduleEntries.pathFilter());
        setStarted(undefined);
        if (notified === 'failed') {
          toast.error(labels.notifyFailed[locale]);
          return;
        }
        toast.success(describeSaved(notified ?? 0, locale));
      },
      // shown in the form, beside what failed to save
      onError: (error) => {
        fail(error);
        // the next edit starts from what somebody else has saved meanwhile
        void queryClient.invalidateQueries(trpc.schedule.getCourseStatus.queryFilter({ courseId }));
      },
    }),
  );

  const editing = courseStatus?.editing;
  const isAdmin = courseStatus?.isAdmin ?? false;

  const handleStartEdit = (): void => {
    if (editing === undefined) return;
    const data: EditData = {
      description: editing.description.markdown,
      targetGroup: editing.targetGroup.markdown,
      maxParticipants: courseStatus?.maxParticipants ?? 0,
      locationId: editing.locationId,
    };
    setStarted({ editing, data });
    setEditData(data);
    setEditError(undefined);
  };

  const handleCancelEdit = (): void => {
    setStarted(undefined);
    setEditError(undefined);
  };

  const save = (notifyPeople: boolean): void => {
    if (started === undefined) return;
    const { editing: stored, data: before } = started;
    updateCourse.mutate({
      courseId,
      updatedAt: stored.updatedAt,
      notifyPeople,
      ...(editData.description !== before.description && {
        description: { markdown: editData.description, locale: stored.description.locale },
      }),
      ...(editData.targetGroup !== before.targetGroup && {
        targetGroup: { markdown: editData.targetGroup, locale: stored.targetGroup.locale },
      }),
      ...(editData.maxParticipants !== before.maxParticipants && {
        maxParticipants: editData.maxParticipants > 0 ? editData.maxParticipants : null,
      }),
      ...(editData.locationId !== before.locationId && { locationId: editData.locationId }),
    });
  };

  const handleSave = async (): Promise<void> => {
    setEditError(undefined);
    if (started === undefined) return;
    const { data: before } = started;
    const isChanged = (Object.keys(before) as (keyof EditData)[]).some(
      (key) => editData[key] !== before[key],
    );
    if (!isChanged) {
      setStarted(undefined);
      return;
    }
    if (
      editData.maxParticipants > 0 &&
      editData.maxParticipants < (courseStatus?.enrolledCount ?? 0)
    ) {
      setEditError(scheduleErrorTexts.maxBelowEnrolled[locale]);
      return;
    }
    const { locationId } = editData;
    if (locationId === undefined || locationId === before.locationId) {
      save(false);
      return;
    }

    setIsAsking(true);
    try {
      const audience = await queryClient.query(
        trpc.schedule.getRelocationAudience.queryOptions(
          { courseId },
          { staleTime: 0, retry: false, networkMode: 'always' },
        ),
      );
      if (audience.reached === 0) save(false);
      else setRelocation({ ...audience, place: placeTitleOf(locationId) ?? '' });
    } catch (error) {
      fail(error);
    } finally {
      setIsAsking(false);
    }
  };

  return {
    canEdit: isAdmin && editing !== undefined,
    isEditing: started !== undefined,
    editError,
    editData,
    isAdmin,
    isSaving: updateCourse.isPending || isAsking,
    relocation,
    handleStartEdit,
    handleCancelEdit,
    handleSave: () => void handleSave(),
    handleRelocationAnswer: (notifyPeople): void => {
      setRelocation(undefined);
      save(notifyPeople);
    },
    handleRelocationClose: () => setRelocation(undefined),
    setEditData,
  };
}
