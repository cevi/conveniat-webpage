'use client';

import { ParticipantsEnrolDrawer } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-enrol-drawer';
import type {
  Course,
  DownloadFormat,
  Participant,
} from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-requests';
import {
  downloadUrl,
  unenrolPerson,
} from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-requests';
import { ParticipantsTable } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-table';
import type { CourseCollection } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-texts';
import {
  describeFull,
  describeOccupancy,
  describeRows,
  describeUnenrolment,
  participantsTexts as texts,
  unenrolFailedMessage,
  unenrolLabel,
  unenrolledMessage,
} from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-texts';
import { useParticipants } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/use-participants';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type { Locale } from '@/types/types';
import { isCancelled } from '@/utils/cancelled-entry';
import { formatUserFullName } from '@/utils/format-user-name';
import {
  Banner,
  Button,
  ConfirmationModal,
  Pill,
  Popup,
  PopupList,
  SearchFilter,
  SearchIcon,
  ShimmerEffect,
  toast,
  useDocumentInfo,
  useModal,
  useTranslation,
} from '@payloadcms/ui';
import { Download, UsersIcon } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const DOWNLOADS: { format: DownloadFormat; label: string }[] = [
  { format: 'pdf', label: 'PDF' },
  { format: 'xlsx', label: 'Excel' },
  { format: 'csv', label: 'CSV' },
];

const toName = ({ fullName, nickname }: Participant): string =>
  formatUserFullName(fullName, nickname);

const DownloadMenu: React.FC<{ course: Course; locale: Locale }> = ({ course, locale }) => (
  <Popup
    caret={false}
    horizontalAlign="right"
    size="small"
    button={
      <Button el="span" buttonStyle="pill" size="small" margin={false} icon="chevron">
        <span className="inline-flex items-center gap-1.5">
          <Download className="size-3.5" aria-hidden />
          {texts.download[locale]}
        </span>
      </Button>
    }
  >
    <PopupList.ButtonGroup>
      {DOWNLOADS.map(({ format, label }) => (
        // Payload's own entry of a popup cannot open a new tab
        <a
          key={format}
          href={downloadUrl(course, format)}
          target="_blank"
          rel="noopener noreferrer"
          className="popup-button-list__button"
        >
          {label}
        </a>
      ))}
    </PopupList.ButtonGroup>
  </Popup>
);

const Occupancy: React.FC<{ taken: number; maximum: number | undefined; locale: Locale }> = ({
  taken,
  maximum,
  locale,
}) => (
  <>
    {maximum !== undefined && (
      <div
        className="mt-2 h-1 w-40 overflow-hidden rounded-full bg-(--theme-elevation-150)"
        aria-hidden
      >
        <div
          className="h-full bg-(--theme-elevation-800)"
          style={{ width: `${String(Math.min(100, (taken / Math.max(1, maximum)) * 100))}%` }}
        />
      </div>
    )}
    <p className="m-0 mt-1 text-sm text-(--theme-elevation-600)">
      {describeOccupancy(taken, maximum, locale)}
    </p>
  </>
);

const EmptyList: React.FC<{ locale: Locale }> = ({ locale }) => (
  <div className="flex flex-col items-center gap-1 px-3 py-6 text-center">
    <UsersIcon className="mb-1 size-7 text-(--theme-elevation-400)" aria-hidden />
    <p className="m-0 font-semibold">{texts.empty[locale]}</p>
    <p className="m-0 max-w-sm text-sm text-(--theme-elevation-600)">{texts.emptyHint[locale]}</p>
  </div>
);

/** The list with its search, and the way to take the selected people out of the entry. */
const EnrolledList: React.FC<{
  course: Course;
  participants: Participant[];
  hidesHof: boolean;
  onChanged: () => Promise<void>;
  locale: Locale;
}> = ({ course, participants, hidesHof, onChanged, locale }) => {
  const { openModal } = useModal();
  const [term, setTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const modalSlug = `participants-unenrol-${course.id}`;

  const words = term.toLowerCase().split(/\s+/);
  const shown = participants.filter((participant) => {
    const text = [toName(participant), ...(hidesHof ? [] : [participant.hof, participant.quartier])]
      .join(' ')
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
  // somebody can sign off in the app while they are selected here
  const selected = participants.filter(({ uuid }) => selectedIds.includes(uuid));

  const unenrol = async (): Promise<void> => {
    setIsBusy(true);
    const failed: Participant[] = [];
    for (const participant of selected) {
      if (!(await unenrolPerson(course, participant.uuid))) failed.push(participant);
    }
    const count = selected.length - failed.length;
    if (count > 0) toast.success(unenrolledMessage(count, locale));
    setError(
      failed.length === 0
        ? undefined
        : unenrolFailedMessage(
            failed.map((participant) => toName(participant)),
            locale,
          ),
    );
    setSelectedIds(failed.map(({ uuid }) => uuid));
    await onChanged();
    setIsBusy(false);
  };

  return (
    <>
      {error !== undefined && (
        <div className="mb-3" role="alert">
          <Banner type="error">{error}</Banner>
        </div>
      )}
      {/* the document's form is around this, and Enter in a field would save it */}
      <div
        className="flex items-center gap-2 rounded-(--style-radius-s) border border-solid border-(--theme-elevation-150) bg-(--theme-input-bg) px-3 py-1.5 focus-within:border-(--theme-elevation-400) [&_.search-filter]:flex-1 [&_input]:bg-transparent!"
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
      >
        <SearchIcon />
        <SearchFilter
          label={texts[hidesHof ? 'filterWithoutHof' : 'filter'][locale]}
          handleChange={(search?: string) => setTerm((search ?? '').trim())}
        />
      </div>
      {/* as high with the buttons as without, so that no row moves away under the pointer */}
      <div className="my-2 flex min-h-10 flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-(--theme-elevation-600)" role="status">
          {describeRows(
            { total: participants.length, shown: shown.length, selected: selected.length },
            locale,
          )}
        </span>
        {selected.length > 0 && (
          <span className="flex flex-wrap gap-2">
            <Button
              margin={false}
              size="small"
              buttonStyle="pill"
              disabled={isBusy}
              onClick={() => setSelectedIds([])}
            >
              {texts.clearSelection[locale]}
            </Button>
            <Button
              margin={false}
              size="small"
              buttonStyle="secondary"
              disabled={isBusy}
              onClick={() => openModal(modalSlug)}
            >
              {texts.unenrol[locale]}
            </Button>
          </span>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="m-0 py-4 text-(--theme-elevation-600)">{texts.noMatch[locale]}</p>
      ) : (
        <ParticipantsTable
          participants={shown}
          selectedIds={selected.map(({ uuid }) => uuid)}
          onSelect={setSelectedIds}
          hidesHof={hidesHof}
          isDisabled={isBusy}
          locale={locale}
        />
      )}
      <ConfirmationModal
        modalSlug={modalSlug}
        heading={`${unenrolLabel(selected.length, locale)}?`}
        body={
          <div>
            <ul className="m-0 mb-4 max-h-60 list-none overflow-y-auto p-0">
              {selected.map((participant) => (
                <li key={participant.uuid}>
                  {[toName(participant), hidesHof ? '' : participant.hof]
                    .filter((part) => part !== '')
                    .join(', ')}
                </li>
              ))}
            </ul>
            <p className="m-0">{describeUnenrolment(selected.length, locale)}</p>
          </div>
        }
        cancelLabel={texts.cancel[locale]}
        confirmLabel={unenrolLabel(selected.length, locale)}
        confirmingLabel={texts.unenrolling[locale]}
        onConfirm={unenrol}
      />
    </>
  );
};

const ParticipantsPanel: React.FC<{
  course: Course;
  /** The number of places as saved; undefined when the entry takes any number of people. */
  maximum: number | undefined;
  isEntryCancelled: boolean;
  locale: Locale;
}> = ({ course, maximum, isEntryCancelled, locale }) => {
  const { participants, hidesHof, hasFailed, reload } = useParticipants(
    course.collection,
    course.id,
  );
  const taken = participants?.length ?? 0;
  const isFull = participants !== undefined && maximum !== undefined && taken >= maximum;

  return (
    <section className="mb-10 rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-4">
        <div>
          <h3 className="m-0 flex items-center gap-2 text-base font-semibold">
            {texts.title[locale]}
            {isFull && (
              <Pill size="small" pillStyle="dark">
                {texts.full[locale]}
              </Pill>
            )}
          </h3>
          {participants !== undefined && (
            <Occupancy taken={taken} maximum={maximum} locale={locale} />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {taken > 0 && <DownloadMenu course={course} locale={locale} />}
          <ParticipantsEnrolDrawer
            course={course}
            enrolledIds={(participants ?? []).map(({ uuid }) => uuid)}
            freePlaces={maximum === undefined ? undefined : Math.max(0, maximum - taken)}
            hidesHof={hidesHof}
            onEnrolled={reload}
            isDisabled={participants === undefined || isFull || isEntryCancelled}
            locale={locale}
          />
        </div>
      </div>
      <div className="px-5 py-4 max-sm:px-3">
        {hasFailed && (
          <div className="mb-3" role="alert">
            <Banner type="error">{texts.loadFailed[locale]}</Banner>
          </div>
        )}
        {(isEntryCancelled || isFull) && (
          <p className="m-0 mb-3 text-sm text-(--theme-elevation-600)">
            {isEntryCancelled ? texts.cancelled[locale] : describeFull(course.collection, locale)}
          </p>
        )}
        {participants === undefined && !hasFailed && (
          <div role="status">
            <span className="sr-only">{texts.loading[locale]}</span>
            <ShimmerEffect height="12rem" />
          </div>
        )}
        {participants !== undefined && taken === 0 && <EmptyList locale={locale} />}
        {participants !== undefined && taken > 0 && (
          <EnrolledList
            course={course}
            participants={participants}
            hidesHof={hidesHof}
            onChanged={reload}
            locale={locale}
          />
        )}
      </div>
    </section>
  );
};

/** Who is enrolled in a Schichteinsatz or a Programmblock, in a tab of its edit view. */
export const ParticipantsAdminUI: React.FC = () => {
  const { id, collectionSlug, data } = useDocumentInfo();
  const { i18n } = useTranslation();
  if (id === undefined || collectionSlug === undefined) return null;

  const saved = data as { participants_max?: number | null; cancelledAt?: string | null };
  return (
    <ParticipantsPanel
      course={{ collection: collectionSlug as CourseCollection, id: String(id) }}
      maximum={saved.participants_max ?? undefined}
      isEntryCancelled={isCancelled(saved)}
      locale={resolveAdminLocale(i18n.language)}
    />
  );
};

export default ParticipantsAdminUI;
