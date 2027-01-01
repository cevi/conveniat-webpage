'use client';
import { SafeErrorBoundary } from '@/components/error-boundary/safe-error-boundary';
import { SetHideHeader } from '@/components/header/hide-header-context';
import { OfflineBanner } from '@/components/offline-banner';
import { Button } from '@/components/ui/buttons/button';
import { floatingButtonClassName } from '@/components/ui/buttons/floating-button';
import { ShareLinkButton } from '@/components/ui/buttons/share-link-button';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { environmentVariables } from '@/config/environment-variables';
import { useScheduleEntries } from '@/context/schedule-entries-context';
import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import { RelocationSheet } from '@/features/schedule/components/relocation-sheet';
import { ScheduleDetailContent } from '@/features/schedule/components/schedule-detail-content';
import { ScheduleDetailSkeleton } from '@/features/schedule/components/schedule-detail-skeleton';
import { ScheduleEditHeaderActions } from '@/features/schedule/components/schedule-edit-header-actions';
import { useForgetDeletedEntry } from '@/features/schedule/hooks/use-forget-deleted-entry';
import { useLeaderNotes } from '@/features/schedule/hooks/use-leader-notes';
import { useProgrammeAgeText } from '@/features/schedule/hooks/use-programme-age-text';
import { useScheduleEdit } from '@/features/schedule/hooks/use-schedule-edit';
import { useScheduleScope } from '@/features/schedule/hooks/use-schedule-scope';
import { annotationOfPlace } from '@/features/schedule/utils/annotation-of-place';
import {
  findOtherSlots,
  findWhatComesNext,
  isForQuartiere,
  quartiereOf,
} from '@/features/schedule/utils/programme-utils';
import { isProvisional } from '@/features/schedule/utils/provisional';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useMapPlaces } from '@/hooks/use-map-places';
import { useNow } from '@/hooks/use-now';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { campClockOf } from '@/utils/camp-clock';
import { isCancelled } from '@/utils/cancelled-entry';
import { queryAvailability } from '@/utils/query-availability';
import { cn } from '@/utils/tailwindcss-override';
import { AlertTriangle, ArrowLeft, CalendarDays, CalendarX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useCallback, useMemo, useState } from 'react';

import { useQuery, useQueryClient } from '@tanstack/react-query';

const labels = {
  back: { de: 'Zurück', en: 'Back', fr: 'Retour' },
  retry: { de: 'Erneut versuchen', en: 'Retry', fr: 'Réessayer' },
  deleted: {
    de: 'Diesen Block gibt es nicht mehr',
    en: 'This block no longer exists',
    fr: 'Ce bloc n’existe plus',
  },
  deletedDescription: {
    de: 'Er wurde aus dem Programm entfernt.',
    en: 'It was removed from the programme.',
    fr: 'Il a été retiré du programme.',
  },
  toProgramme: { de: 'Zum Programm', en: 'To the programme', fr: 'Voir le programme' },
  errorLoading: {
    de: 'Beim Laden des Zeitplaneintrags ist ein Fehler aufgetreten.',
    en: 'Something went wrong loading the schedule entry.',
    fr: "Une erreur est survenue lors du chargement de l'entrée du planning.",
  },
  loadFailed: {
    de: 'Der Programmpunkt konnte nicht geladen werden',
    en: 'The programme block could not be loaded',
    fr: 'Le bloc du programme n’a pas pu être chargé',
  },
} as const;

/**
 * below the preview banner, when there is one, and above the bottom navigation; on a desktop in
 * the free area beside the menu and the tabs, under the header, right of the Programm's list,
 * which is 400px wide there (see the schedule page)
 */
const containerClassName =
  'fixed inset-x-0 top-(--app-top-inset) bottom-(--app-tab-bar-height) z-[110] flex flex-col overflow-hidden bg-page xl:top-(--app-content-top) xl:left-[calc(var(--app-content-left)+400px)] xl:z-0';

const pickBlockLabels = {
  title: { de: 'Wähle einen Block', en: 'Choose a block', fr: 'Choisis un bloc' },
  description: {
    de: 'Er öffnet sich hier, das Programm bleibt daneben.',
    en: 'It opens here, next to the program.',
    fr: 'Il s’ouvre ici, à côté du programme.',
  },
} as const;

/** What a desktop shows beside the Programm while no block is open; a phone shows the list. */
export const NoBlockSelected: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  return (
    <div className={cn(containerClassName, 'hidden items-center justify-center xl:flex')}>
      <EmptyState
        icon={CalendarDays}
        title={pickBlockLabels.title[locale]}
        description={pickBlockLabels.description[locale]}
      />
    </div>
  );
};

interface ScheduleDetailViewProperties {
  id: string;
  /**
   * Shown beside the list on a desktop without being opened, see `ScheduleComponent`: nothing
   * to go back to, and the address stays the list's until another block is opened from it.
   */
  isSuggested?: boolean;
}

/**
 * The page of one block: its place on a map at the top, with the way back, sharing and the star
 * floating over it, and below everything the block holds. Fetches through tRPC and falls back
 * to the offline copies, so a block once seen opens without signal.
 */
export const ScheduleDetailView: React.FC<ScheduleDetailViewProperties> = ({
  id: initialId,
  isSuggested = false,
}) => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const router = useRouter();
  // set once the user opens another slot or block from this page
  const [openedId, setOpenedId] = useState<string>();
  const { myQuartierIds } = useScheduleScope();

  const queryClient = useQueryClient();

  // 1. Try to find the entry in the local TanStack DB cache first (offline support)
  const { entries: localEntries } = useScheduleEntries();

  // 2. Also check the schedule list cache from tRPC (direct cache read + query hook)
  // eslint-disable-next-line unicorn/no-useless-undefined
  const { data: scheduleList } = useQuery(trpc.schedule.getScheduleEntries.queryOptions(undefined));
  const trpcDirectEntries = queryClient.getQueryData(trpc.schedule.getScheduleEntries.queryKey());
  const allEntries = scheduleList ?? trpcDirectEntries ?? localEntries;

  // A link to a block, shared from another Quartier or tapped in the whole camp's list, opens
  // on the user's own slot of it. Everything below, the facts, enrolment, the star, sharing and
  // editing, is about that one slot.
  const ownSlotId = useMemo(() => {
    if (myQuartierIds.size === 0) return;
    const opened = allEntries.find((candidate) => candidate.id === initialId);
    if (opened === undefined) return;
    return [opened, ...findOtherSlots(allEntries, opened)].find(
      (candidate) => quartiereOf(candidate).length > 0 && isForQuartiere(candidate, myQuartierIds),
    )?.id;
  }, [allEntries, initialId, myQuartierIds]);
  // The page stays on the slot it chose when the list loses that slot or the one the link names:
  // only the server's answer about the slot itself says whether it is gone.
  const [chosenSlot, setChosenSlot] = useState<{ linkedId: string; id: string }>();
  const chosenSlotId = chosenSlot?.linkedId === initialId ? chosenSlot.id : undefined;
  const isChosenSlotListed = allEntries.some((candidate) => candidate.id === chosenSlotId);
  const slotId =
    chosenSlotId !== undefined && !isChosenSlotListed ? chosenSlotId : (ownSlotId ?? chosenSlotId);
  if (slotId !== undefined && slotId !== chosenSlotId) {
    setChosenSlot({ linkedId: initialId, id: slotId });
  }
  const id = openedId ?? slotId ?? initialId;

  const cachedEntry = localEntries.find((entry) => entry.id === id);
  const listCachedEntry =
    scheduleList?.find((entry) => entry.id === id) ??
    trpcDirectEntries?.find((entry) => entry.id === id);

  // 3. Check direct tRPC cache for getById or run query
  const directGetById = queryClient.getQueryData(trpc.schedule.getById.queryKey({ id }));
  const entryQuery = useQuery(trpc.schedule.getById.queryOptions({ id }));
  const { data: fetchedEntry } = entryQuery;

  // `null` is the server's word that the block is gone, `undefined` that it has not answered.
  // Only the first may hide a stored copy.
  const isDeleted = fetchedEntry === null;
  useForgetDeletedEntry(id, isDeleted);

  // Prefer fetched/cached entry
  const entry = isDeleted
    ? undefined
    : ((fetchedEntry as unknown as CampScheduleEntry | undefined) ??
      (directGetById as unknown as CampScheduleEntry | undefined) ??
      (listCachedEntry as unknown as CampScheduleEntry | undefined) ??
      (cachedEntry as unknown as CampScheduleEntry | undefined));

  // The list and the block are fetched apart, so a cancellation or its undoing can be in one of
  // the two only. The copy saved last knows. When it arrived says nothing: the server answers
  // with its cached list once more after an edit.
  const isListNewer = (listCachedEntry?.updatedAt ?? '') > (entry?.updatedAt ?? '');
  const newestEntry = isListNewer ? listCachedEntry : entry;
  const isOff = newestEntry !== undefined && isCancelled(newestEntry);
  const { dayKey: todayKey } = campClockOf(useNow());
  const isMarkedProvisional = newestEntry !== undefined && isProvisional(newestEntry, todayKey);

  const ageText = useProgrammeAgeText(locale, id);

  // 4. Get course status for admin check
  const { data: courseStatus } = useQuery(
    trpc.schedule.getCourseStatus.queryOptions(
      { courseId: id },
      {
        enabled: !!entry,
        staleTime: 1000 * 60 * 5,
        refetchOnWindowFocus: false,
        /**
         * The status is persisted to IndexedDB, and the default `refetchOnMount` trusts it for
         * five minutes. That is fine for the enrolment counts, which every mutation invalidates -
         * but `isAdmin` is decided by the organiser relationship in the CMS, which changes
         * without any mutation this client ever makes. Somebody just added as an organiser would
         * keep their cached `isAdmin: false` and miss the admin actions and the participant list.
         * Revalidate on every open - it is one small request on a deliberate
         * navigation, and `networkMode: 'online'` still serves the cached value when offline.
         */
        refetchOnMount: 'always',
      },
    ),
  );

  // The block in all its slots: the one shown, and the others listed below it
  const { slotEntry, isOwnSlot, otherSlots, whatComesNext } = useMemo(() => {
    const self = allEntries.find((candidate) => candidate.id === id);
    if (self === undefined) {
      return {
        slotEntry: undefined,
        isOwnSlot: false,
        otherSlots: [],
        whatComesNext: { next: undefined, nextBlock: undefined },
      };
    }
    // the timeline the block sits on: the user's, or that of the Quartiere the slot is for
    const timeline =
      myQuartierIds.size > 0 ? myQuartierIds : new Set(quartiereOf(self).map(({ id: q }) => q));
    return {
      slotEntry: self,
      isOwnSlot:
        myQuartierIds.size > 0 &&
        quartiereOf(self).length > 0 &&
        isForQuartiere(self, myQuartierIds),
      otherSlots: findOtherSlots(allEntries, self),
      whatComesNext: findWhatComesNext(allEntries, self, timeline),
    };
  }, [allEntries, id, myQuartierIds]);

  const {
    leaderNotes,
    missingLeaderNotes,
    retry: retryLeaderNotes,
  } = useLeaderNotes(id, slotEntry?.hasLeaderSection === true, !!entry);

  // 5. Use shared edit hook
  const { data: places } = useMapPlaces(locale, { enabled: courseStatus?.isAdmin === true });
  const {
    canEdit,
    isEditing,
    editError,
    editData,
    isAdmin,
    isSaving,
    relocation,
    handleStartEdit,
    handleCancelEdit,
    handleSave,
    handleRelocationAnswer,
    handleRelocationClose,
    setEditData,
  } = useScheduleEdit({
    courseId: id,
    locale,
    courseStatus: courseStatus ?? undefined,
    placeTitleOf: (placeId) => annotationOfPlace(places, placeId)?.title,
  });

  const navigateToEntry = useCallback(
    (entryId: string): void => {
      setOpenedId(entryId);
      // Update the URL without triggering a Next.js navigation to avoid
      // tearing down the React tree (which breaks TRPCProvider's promise chain)
      // Keep the other parameters: the date and the scope decide what "back" returns to.
      const parameters = new URLSearchParams(globalThis.location.search);
      parameters.set('id', entryId);
      const url = `/app/schedule?${parameters.toString()}`;
      // from a suggested block a new entry, so back returns to the list as it was
      if (isSuggested) globalThis.history.pushState(undefined, '', url);
      else globalThis.history.replaceState(undefined, '', url);
    },
    [isSuggested],
  );

  // The block was the first page this document loaded, from a shared link or a push: there is
  // nothing in the app to go back to. The server render has a `performance` but no `location`.
  const [isEntryPage] = useState(
    () =>
      typeof location !== 'undefined' &&
      performance.getEntriesByType('navigation')[0]?.name === location.href,
  );

  /**
   * Back to where the block was opened from, the list or a place on the Karte. Where the block
   * is the entry page, `router.back()` would leave the app or land on a blank page, so it goes to
   * the day's list instead.
   */
  const goBack = (): void => {
    if (!isEntryPage) {
      router.back();
      return;
    }
    openProgramme();
  };

  const openProgramme = (): void => {
    const parameters = new URLSearchParams(globalThis.location.search);
    parameters.delete('id');
    const query = parameters.toString();
    router.replace(query === '' ? '/app/schedule' : `/app/schedule?${query}`);
  };

  const backButton = isSuggested ? undefined : (
    <button
      type="button"
      onClick={goBack}
      className={floatingButtonClassName}
      aria-label={labels.back[locale]}
    >
      <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
    </button>
  );

  // Loading state (only when fetching and no cache)
  const availability = queryAvailability(entryQuery);
  if (availability === 'loading' && !entry) {
    return (
      <>
        <SetHideHeader value />
        <div className={containerClassName}>
          <div className="absolute inset-x-0 top-0 z-20 flex p-3">{backButton}</div>
          <div className="flex-1 overflow-y-auto">
            <ScheduleDetailSkeleton />
          </div>
        </div>
      </>
    );
  }

  // Deleted, or neither a copy nor an answer
  if (!entry) {
    return (
      <>
        <SetHideHeader value />
        <div className={cn(containerClassName, 'items-center justify-center')}>
          <div className="absolute inset-x-0 top-0 z-20 flex p-3">{backButton}</div>
          {isDeleted ? (
            // announced, because it may replace a block somebody is reading
            <div role="status">
              <EmptyState
                icon={CalendarX}
                title={labels.deleted[locale]}
                description={labels.deletedDescription[locale]}
                action={
                  <Button variant="quiet" size="touch" onClick={openProgramme}>
                    {labels.toProgramme[locale]}
                  </Button>
                }
              />
            </div>
          ) : (
            <QueryUnavailable
              query={entryQuery}
              errorTitle={labels.loadFailed[locale]}
              locale={locale}
            />
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <SetHideHeader value />

      {/* Fills the screen above the bottom navigation, which stays */}
      <div className={containerClassName}>
        {/* on a phone the page covers the app's banner, a desktop shows that one */}
        <OfflineBanner locale={locale} note={ageText} className="xl:hidden" />

        {/* Floating over the map: the way back on the left, sharing and the star on the right */}
        <div className="pointer-events-none absolute inset-x-0 top-(--offline-banner-height,0px) z-20 flex items-start justify-between p-3 [&>*]:pointer-events-auto">
          {/* holds the place of the way back, so the actions stay on the right */}
          {backButton ?? <span />}
          <ScheduleEditHeaderActions
            entryId={entry.id}
            locale={locale}
            canEdit={canEdit}
            isEditing={isEditing}
            isSaving={isSaving}
            onStartEdit={handleStartEdit}
            onCancelEdit={handleCancelEdit}
            onSave={handleSave}
            buttonClassName={floatingButtonClassName}
            before={
              <ShareLinkButton
                url={`${environmentVariables.NEXT_PUBLIC_APP_HOST_URL}/app/schedule?id=${entry.id}`}
                title={entry.title}
                locale={locale}
                compact
                className={floatingButtonClassName}
              />
            }
          />
        </div>

        {/* keyed by the entry, so another slot or the next block opens at the top */}
        <div key={id} className="flex-1 overflow-x-hidden overflow-y-auto">
          <SafeErrorBoundary
            fallback={
              <EmptyState
                icon={AlertTriangle}
                title={labels.errorLoading[locale]}
                className="h-full justify-center"
                action={
                  <Button variant="quiet" size="touch" onClick={() => globalThis.location.reload()}>
                    {labels.retry[locale]}
                  </Button>
                }
              />
            }
          >
            <ScheduleDetailContent
              entry={entry}
              isOff={isOff}
              isProvisional={isMarkedProvisional}
              locale={locale}
              isEditing={isEditing}
              isAdmin={isAdmin}
              courseStatus={courseStatus ?? undefined}
              editData={editData}
              onEditDataChange={setEditData}
              editLocation={annotationOfPlace(places, editData.locationId)}
              editError={editError}
              slotEntry={slotEntry}
              isOwnSlot={isOwnSlot}
              myQuartierIds={myQuartierIds}
              otherSlots={otherSlots}
              whatComesNext={whatComesNext}
              onOpenEntry={navigateToEntry}
              leaderNotes={leaderNotes}
              missingLeaderNotes={missingLeaderNotes}
              onRetryLeaderNotes={retryLeaderNotes}
            />
          </SafeErrorBoundary>
        </div>

        <RelocationSheet
          relocation={relocation}
          onAnswer={handleRelocationAnswer}
          onClose={handleRelocationClose}
          locale={locale}
        />
      </div>
    </>
  );
};
