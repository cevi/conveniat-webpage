import { QuartierBadge, QuartierGroupBadge } from '@/components/quartier/quartier-badge';
import { CancelledPill } from '@/components/ui/cancelled-pill';
import { FactRow } from '@/components/ui/fact-row';
import { SectionLabel } from '@/components/ui/section-label';
import { LexicalRichTextSection } from '@/features/payload-cms/components/content-blocks/lexical-rich-text-section';
import type {
  CampMapAnnotation,
  CampScheduleEntry,
  User,
} from '@/features/payload-cms/payload-types';
import type { LeaderNotes } from '@/features/schedule/api/viewer';
import { BringChecklist } from '@/features/schedule/components/bring-checklist';
import { CourseChatSection } from '@/features/schedule/components/course-chat-section';
import { EnrollmentAction } from '@/features/schedule/components/enrollment-action';
import { OrganiserContacts } from '@/features/schedule/components/organiser-contacts';
import { ParticipantList } from '@/features/schedule/components/participant-list';
import { ProvisionalNote } from '@/features/schedule/components/provisional-mark';
import { ScheduleDetailActions } from '@/features/schedule/components/schedule-detail-actions';
import type { DetailTab } from '@/features/schedule/components/schedule-detail-tabs';
import {
  DetailTabBar,
  LeaderNotesMissing,
  leaderTabsOf,
  MaterialTab,
  SafetyTab,
  StepsTab,
} from '@/features/schedule/components/schedule-detail-tabs';
import { ScheduleEditForm } from '@/features/schedule/components/schedule-edit-form';
import { mapCenterOf, ScheduleMiniMap } from '@/features/schedule/components/schedule-mini-map';
import { ScheduleStoryRows } from '@/features/schedule/components/schedule-story-rows';
import { programmeLabels } from '@/features/schedule/constants/schedule-labels';
import {
  ScheduleStatusProvider,
  useCourseStatus,
} from '@/features/schedule/context/schedule-status-context';
import type { EditData } from '@/features/schedule/hooks/use-schedule-edit';
import type { CourseStatus } from '@/features/schedule/types/course-status';
import type { CampScheduleEntryFrontendType } from '@/features/schedule/types/types';
import { getCategoryAccent } from '@/features/schedule/utils/category-utils';
import { resolveLocation } from '@/features/schedule/utils/location-utils';
import {
  hasRichText,
  isDescriptionRedundant,
  isForQuartiere,
  quartiereOf,
  slotOf,
} from '@/features/schedule/utils/programme-utils';
import { formatDuration } from '@/features/schedule/utils/time-utils';
import { useOnlineStatus } from '@/hooks/use-online-status';

import type { Locale } from '@/types/types';
import { isCancelled } from '@/utils/cancelled-entry';
import { formatScheduleDay } from '@/utils/format-schedule-date-time';
import { cn } from '@/utils/tailwindcss-override';
import { AlertTriangle, ChevronRight, Clock, MapPin, Target, Users } from 'lucide-react';
import type React from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useState } from 'react';

const labels = {
  location: { de: 'Ort', en: 'Location', fr: 'Lieu' },
  targetGroup: { de: 'Zielgruppe', en: 'Target Group', fr: 'Groupe cible' },
  dateTime: { de: 'Datum & Zeit', en: 'Date & Time', fr: 'Date & Heure' },
  enrollment: { de: 'Anmeldung', en: 'Enrollment', fr: 'Inscription' },
} as const;

const EnrollmentSection: React.FC<{
  courseId: string;
  timeslot: CampScheduleEntry['timeslot'];
  /** what the block itself says, for as long as its status is missing */
  isEnrolmentEnabled: boolean;
  locale: Locale;
}> = ({ courseId, timeslot, isEnrolmentEnabled, locale }) => {
  const { status, availability } = useCourseStatus(courseId);

  const hasEnrolment =
    status === undefined
      ? isEnrolmentEnabled && availability !== 'ready'
      : status.enableEnrolment === true;
  if (!hasEnrolment) return <></>;

  return (
    <section>
      <SectionLabel>{labels.enrollment[locale]}</SectionLabel>
      <div className="mt-2">
        <EnrollmentAction courseId={courseId} timeslot={timeslot} />
      </div>
    </section>
  );
};

interface ScheduleDetailContentProperties {
  entry: CampScheduleEntry;
  /** the block was cancelled, by the newest copy the page has */
  isOff?: boolean;
  /** the time and place can still change, by the newest copy the page has */
  isProvisional?: boolean;
  locale: Locale;
  isEditing?: boolean;
  isAdmin?: boolean;
  courseStatus?: CourseStatus | undefined;
  /** what the organiser has typed so far; only read while editing */
  editData?: EditData | undefined;
  onEditDataChange?: Dispatch<SetStateAction<EditData>>;
  /** the place chosen in the edit, as far as the phone knows the places of the map */
  editLocation?: CampMapAnnotation | undefined;
  editError?: string | undefined;
  /** the slot of the block the facts are about: the user's own, else the one opened */
  slotEntry?: CampScheduleEntryFrontendType | undefined;
  /** `slotEntry` is the slot of the user's Quartier */
  isOwnSlot?: boolean;
  /** the user's Quartiere, filled in among the block's */
  myQuartierIds?: ReadonlySet<string>;
  /** the other slots of the same block on the same day */
  otherSlots?: CampScheduleEntryFrontendType[];
  /** what comes after the block on its own timeline: the next stop and the next block */
  whatComesNext?: {
    next: CampScheduleEntryFrontendType | undefined;
    nextBlock: CampScheduleEntryFrontendType | undefined;
  };
  /** opens another entry in place: another slot, or the block that comes next */
  onOpenEntry?: (entryId: string) => void;
  /** what the block holds for the people running it; absent for everybody else */
  leaderNotes?: LeaderNotes | null | undefined;
  /** why a leader does not see the notes this block has, see `useLeaderNotes` */
  missingLeaderNotes?: 'offline' | 'error' | undefined;
  onRetryLeaderNotes?: () => void;
}

/** The save button floats over the page, so what it reports may be out of sight further up. */
const scrollIntoView = (element: HTMLElement | null): void =>
  element?.scrollIntoView({ block: 'center' });

const startOf = (entry: Pick<CampScheduleEntryFrontendType, 'timeslot'>): string =>
  entry.timeslot.time.split(' - ')[0] ?? '';

/**
 * "Danach": the next stop on the block's own timeline, and the block after it when the next stop
 * is a meal, which has no page of its own. Leads to that block.
 */
const WhatComesNextCard: React.FC<{
  next: CampScheduleEntryFrontendType;
  nextBlock: CampScheduleEntryFrontendType | undefined;
  locale: Locale;
  /** wraps the card in a link to the next block, or leaves it as it is */
  link: (content: React.ReactNode, className: string) => React.ReactNode;
}> = ({ next, nextBlock, locale, link }) => {
  const className = cn(
    'focus-visible:focus-surface mt-2 flex min-h-16 items-center gap-3 rounded-[14px] bg-quiet px-3.5 py-3',
    nextBlock !== undefined && 'hover:bg-chip transition-colors',
  );
  const content = (
    <>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-bold tracking-[0.08em] text-green-700 uppercase">
          {programmeLabels.afterwards[locale]}
        </div>
        <div className="mt-0.5 truncate text-[15px] font-semibold text-green-900">
          <span className="tabular-nums">{startOf(next)}</span> {next.title}
          {nextBlock !== undefined && nextBlock.id !== next.id && (
            <span className="font-normal text-green-700">
              {' · '}
              {programmeLabels.thenNext[locale].replace('{{title}}', nextBlock.title)}
            </span>
          )}
        </div>
      </div>
      {nextBlock !== undefined && (
        <ChevronRight className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
      )}
    </>
  );
  return <>{link(content, className) ?? <div className={className}>{content}</div>}</>;
};

export const ScheduleDetailContent: React.FC<ScheduleDetailContentProperties> = ({
  entry,
  isOff = false,
  isProvisional = false,
  locale,
  isEditing = false,
  isAdmin = false,
  courseStatus,
  editData,
  onEditDataChange,
  editLocation,
  editError,
  slotEntry,
  isOwnSlot = false,
  myQuartierIds = new Set<string>(),
  otherSlots = [],
  whatComesNext,
  onOpenEntry,
  leaderNotes,
  missingLeaderNotes,
  onRetryLeaderNotes,
}) => {
  const [selectedTab, setSelectedTab] = useState<DetailTab>('overview');
  const location = (isEditing ? editLocation : undefined) ?? resolveLocation(entry.location);
  const organisers = (entry.organiser ?? []) as User[];
  const isOnline = useOnlineStatus();
  const accent = getCategoryAccent(entry.category);
  // guarded: a phone can restore a form this version does not know
  const form = (programmeLabels.form as Record<string, Record<Locale, string> | undefined>)[
    entry.form ?? ''
  ]?.[locale];
  const label = [accent.label, form].filter((part) => part !== undefined && part !== '');

  // the facts are about the user's own slot of the block, where they have one
  const shown = slotEntry ?? entry;
  const slot = slotOf(shown);
  const date = formatScheduleDay(locale, shown.timeslot.date);
  const timeText = [date, shown.timeslot.time.replace(' - ', '–')]
    .filter((part) => part !== '')
    .join(' · ');
  const steps = entry.steps ?? [];
  const bring = entry.bring ?? [];
  const quartiere = quartiereOf(shown).filter(({ name }) => name !== undefined);
  const hasMap = location !== undefined && mapCenterOf(location) !== undefined;
  const showDescription = !isDescriptionRedundant(entry.description, entry.title);

  // Editing happens on the overview, and a tab can vanish under the reader when the block changes.
  const tabs: DetailTab[] = [
    'overview',
    ...(steps.length > 0 && slot !== undefined ? (['steps'] as const) : []),
    ...leaderTabsOf(leaderNotes),
  ];
  const activeTab = !isEditing && tabs.includes(selectedTab) ? selectedTab : 'overview';

  /** a link that opens another entry in place, keeping the date and the view in the URL */
  const entryLink = (
    target: CampScheduleEntryFrontendType,
    className: string,
    children: React.ReactNode,
  ): React.ReactNode => (
    <a
      href={`/app/schedule?id=${target.id}`}
      onClick={(event) => {
        if (onOpenEntry === undefined) return;
        event.preventDefault();
        onOpenEntry(target.id);
      }}
      className={className}
    >
      {children}
    </a>
  );

  const next = whatComesNext?.next;
  const nextBlock = whatComesNext?.nextBlock;

  return (
    <ScheduleStatusProvider courseIds={[entry.id]} isOnline={isOnline}>
      <article className="mx-auto w-full max-w-xl overflow-x-hidden pb-6">
        {/* Where it is, first: the question people open a block with */}
        {location !== undefined && hasMap && <ScheduleMiniMap location={location} />}

        <div
          className={cn(
            'bg-page relative space-y-4 px-4 pb-4 sm:px-6',
            // without a map, the floating buttons sit over the panel and need the room
            hasMap ? '-mt-4 rounded-t-[18px] pt-5' : 'pt-[72px]',
          )}
        >
          {/* Error Banner */}
          {editError && (
            <div
              ref={scrollIntoView}
              role="alert"
              className="border-danger-line bg-danger-soft text-danger-text flex items-center gap-2 rounded-[14px] border px-3.5 py-3 text-[13px] font-medium"
            >
              <AlertTriangle className="text-danger h-4 w-4 shrink-0" aria-hidden="true" />
              {editError}
            </div>
          )}

          {/* Header: category, title and what the block is about */}
          <header className="space-y-2">
            {label.length > 0 && (
              <div
                className={cn(
                  'flex items-center gap-2 text-xs font-bold tracking-[0.08em] uppercase',
                  accent.text,
                )}
              >
                <span className={cn('h-2 w-2 rounded-full', accent.bar)} />
                {label.join(' · ')}
              </div>
            )}
            {isOff && <CancelledPill locale={locale} />}
            <h1
              className={cn(
                'font-heading text-heading text-[28px] leading-[1.15] font-extrabold text-balance',
                isOff && 'text-green-700 line-through',
              )}
            >
              {entry.title}
            </h1>
            {!isEditing && showDescription && (
              <div className="prose prose-gray max-w-none text-[15px] leading-normal text-green-700">
                <LexicalRichTextSection richTextSection={entry.description} locale={locale} />
              </div>
            )}
          </header>

          {isEditing && editData !== undefined && (
            <ScheduleEditForm
              courseStatus={courseStatus}
              data={editData}
              onChange={(change) => onEditDataChange?.((previous) => ({ ...previous, ...change }))}
              placeTitle={location?.title}
              time={timeText}
              locale={locale}
            />
          )}

          {/* the reminder is for the slot shown, the user's own where they have one */}
          {!isEditing && !isOff && (
            <ScheduleDetailActions
              entryId={shown.id}
              timeslot={shown.timeslot}
              locationId={location?.id}
              locale={locale}
            />
          )}

          {missingLeaderNotes !== undefined && !isEditing && (
            <LeaderNotesMissing
              reason={missingLeaderNotes}
              onRetry={onRetryLeaderNotes}
              locale={locale}
            />
          )}

          {tabs.length > 1 && !isEditing && (
            <DetailTabBar
              tabs={tabs}
              active={activeTab}
              onSelect={setSelectedTab}
              locale={locale}
            />
          )}

          {activeTab === 'steps' && slot !== undefined && (
            <StepsTab
              steps={steps}
              startMinutes={slot.start}
              accentText={accent.text}
              locale={locale}
            />
          )}
          {activeTab === 'material' && leaderNotes && (
            <MaterialTab notes={leaderNotes} locale={locale} />
          )}
          {activeTab === 'safety' && leaderNotes && (
            <SafetyTab notes={leaderNotes} locale={locale} />
          )}

          {activeTab === 'overview' && !isEditing && (
            <>
              {isProvisional && <ProvisionalNote about="block" locale={locale} />}
              {/* When, where and who */}
              <div className="border-line overflow-hidden rounded-[14px] border bg-white">
                <FactRow
                  icon={Clock}
                  title={
                    <span className={cn('tabular-nums', isOff && 'line-through')}>{timeText}</span>
                  }
                  sub={[
                    slot !== undefined && slot.end > slot.start
                      ? formatDuration(slot.end - slot.start)
                      : undefined,
                    isOwnSlot ? programmeLabels.ownSlot[locale] : undefined,
                  ]
                    .filter((part) => part !== undefined)
                    .join(' · ')}
                />

                {location !== undefined && (
                  <FactRow
                    icon={MapPin}
                    title={location.title}
                    sub={programmeLabels.showOnMap[locale]}
                    href={`/app/map?locationId=${location.id}`}
                  />
                )}

                {/* a block that names no Quartier is for everybody, and says so */}
                {quartiere.length === 0 && (
                  <FactRow icon={Users} title={programmeLabels.wholeCamp[locale]} />
                )}
                {quartiere.length > 0 && (
                  <FactRow icon={Users}>
                    <div
                      className="flex flex-wrap gap-1.5"
                      aria-label={programmeLabels.quartiere[locale]}
                    >
                      {quartiere.map((quartier) => (
                        <QuartierBadge
                          key={quartier.id}
                          quartier={quartier}
                          isMine={myQuartierIds.has(quartier.id)}
                          withRufname
                        />
                      ))}
                    </div>
                  </FactRow>
                )}

                <ScheduleStoryRows
                  entryIds={[...new Set([entry.id, shown.id, ...otherSlots.map(({ id }) => id)])]}
                  furtherPage={entry.furtherPage}
                  furtherPageLabel={entry.furtherPageLabel}
                  locale={locale}
                />

                {/* Target Group */}
                {/* a draft can hold an empty target group, which would leave the label alone */}
                {hasRichText(entry.target_group) && (
                  <FactRow icon={Target} title={labels.targetGroup[locale]}>
                    {entry.target_group && (
                      <div className="font-body mt-px text-[13px] leading-[18px] text-green-700">
                        <LexicalRichTextSection
                          richTextSection={entry.target_group}
                          locale={locale}
                        />
                      </div>
                    )}
                  </FactRow>
                )}
              </div>

              {/* The same block for the other Quartiere */}
              {otherSlots.length > 0 && (
                <section>
                  <SectionLabel>{programmeLabels.otherTimeSlots[locale]}</SectionLabel>
                  <ul className="mt-2 space-y-1.5">
                    {otherSlots.map((other) => {
                      // the way back to the user's own slot after looking at another
                      const isMine =
                        quartiereOf(other).length > 0 && isForQuartiere(other, myQuartierIds);
                      return (
                        <li key={other.id}>
                          {entryLink(
                            other,
                            // as the slots of a block in the Programm: the Quartiere, their time
                            cn(
                              'flex min-h-11 items-center gap-3 rounded-xl border px-3 py-1.5 transition-colors',
                              isMine
                                ? 'border-tint-line bg-tint'
                                : 'bg-quiet hover:bg-chip border-transparent',
                            ),
                            <>
                              <span className="flex min-w-0 flex-1">
                                <QuartierGroupBadge
                                  quartiere={quartiereOf(other)}
                                  myQuartierIds={myQuartierIds}
                                />
                              </span>
                              {isCancelled(other) && <CancelledPill locale={locale} />}
                              <span
                                className={cn(
                                  'shrink-0 text-[13px] font-semibold whitespace-nowrap text-green-900 tabular-nums',
                                  isCancelled(other) && 'text-green-700 line-through',
                                )}
                              >
                                {other.timeslot.time.replace(' - ', '–')}
                              </span>
                              {isMine && (
                                <span className="sr-only">
                                  {programmeLabels.yourQuartier[locale]}
                                </span>
                              )}
                            </>,
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {bring.length > 0 && (
                <BringChecklist entryId={entry.id} items={bring} locale={locale} />
              )}

              {isAdmin && <CourseChatSection courseStatus={courseStatus} locale={locale} />}

              {/* Enrollment Section (when enabled) */}
              {!isOff && (
                <EnrollmentSection
                  courseId={entry.id}
                  timeslot={entry.timeslot}
                  isEnrolmentEnabled={entry.enable_enrolment === true}
                  locale={locale}
                />
              )}

              {/* Participant List (organisers only, when enrolment is enabled) */}
              {isAdmin && <ParticipantList courseId={entry.id} courseStatus={courseStatus} />}

              <OrganiserContacts organisers={organisers} locale={locale} />
            </>
          )}

          {/* What comes after it on the own timeline, and the way to the next block */}
          {next !== undefined && !isEditing && (
            <WhatComesNextCard
              next={next}
              nextBlock={nextBlock}
              locale={locale}
              link={(content, className) =>
                nextBlock === undefined ? undefined : entryLink(nextBlock, className, content)
              }
            />
          )}
        </div>
      </article>
    </ScheduleStatusProvider>
  );
};
