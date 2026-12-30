'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/buttons/button';
import type { SheetSnap } from '@/components/ui/peek-sheet';
import { SHEET_PEEK_ATTRIBUTE } from '@/components/ui/peek-sheet';
import { AnnotationDrawerHeader } from '@/features/map/components/map-annotations/drawer-header';
import { AnnotationScheduleTableComponent } from '@/features/map/components/map-annotations/sections/annotation-schedule-table-component';
import { AnnotationDescriptionSection } from '@/features/map/components/map-annotations/sections/description-section';
import { AnnotationImagesSection } from '@/features/map/components/map-annotations/sections/image-section';
import { OpenReportsSection } from '@/features/map/components/map-annotations/sections/open-reports-section';
import { AnnotationOpeningHoursSection } from '@/features/map/components/map-annotations/sections/opening-hours-section';
import { PrivateReportLink } from '@/features/map/components/problem-report/private-report-link';
import { ProblemChoice } from '@/features/map/components/problem-report/problem-choice';
import type { SentReport } from '@/features/map/components/problem-report/problem-details';
import { ProblemDetails } from '@/features/map/components/problem-report/problem-details';
import { ProblemSent } from '@/features/map/components/problem-report/problem-sent';
import { ReportEntry } from '@/features/map/components/problem-report/report-entry';
import { useFlyToAnnotation } from '@/features/map/hooks/use-fly-to-annotation';
import { useForumAccess } from '@/features/map/hooks/use-forum-access';
import { useOpenReports } from '@/features/map/hooks/use-open-reports';
import type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  PlaceProblem,
} from '@/features/map/types/types';
import {
  ANNOTATION_DRAWER_ATTRIBUTE,
  BELOW_MAP_SEARCH,
} from '@/features/map/utils/annotation-focus';
import { composerHrefFor } from '@/features/map/utils/nearest-annotation';
import type { ForumPostSummary } from '@/lib/forum-shared';
import { problemReportText } from '@/lib/problem-report-texts';
import type { Locale } from '@/types/types';
import { ArrowLeft } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

/** Where a new report about the place goes: its position, or the first corner of an area. */
const reportCoordinatesOf = (
  annotation: CampMapAnnotationPoint | CampMapAnnotationPolygon,
): [number, number] | undefined => {
  if (!('geometry' in annotation)) return undefined;
  if (Array.isArray(annotation.geometry.coordinates[0])) return annotation.geometry.coordinates[0];
  return annotation.geometry.coordinates as [number, number];
};

/** Where a report about the place stands: a problem is chosen, described, or sent. */
type ReportStep =
  | { name: 'choose' }
  | { name: 'describe'; problem: PlaceProblem }
  | { name: 'sent'; problem: PlaceProblem; report: SentReport };

const isAbout = (post: ForumPostSummary, problem: PlaceProblem): boolean =>
  problem.allLabels.some((label) => label.toLowerCase() === post.title.trim().toLowerCase());

/** The way back to the step before, at the start of the sheet's title. */
const BackButton: React.FC<{ onClick: () => void; locale: Locale }> = ({ onClick, locale }) => (
  <Button
    variant="plain"
    size="touchIcon"
    aria-label={problemReportText.back[locale]}
    onClick={onClick}
    className="-mr-1 -ml-3 text-green-900"
  >
    <ArrowLeft aria-hidden="true" />
  </Button>
);

/** Puts the focus on a step as it opens: the button that led to it is gone. */
const ReportStepContent: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => {
  const step = useRef<HTMLDivElement>(null);
  useEffect(() => step.current?.focus({ preventScroll: true }), []);
  return (
    <div
      ref={step}
      role="group"
      aria-label={label}
      tabIndex={-1}
      {...{ [SHEET_PEEK_ATTRIBUTE]: '' }}
      className="flex flex-col gap-2 pt-1 outline-none"
    >
      {children}
    </div>
  );
};

/**
 * What the map knows of the place that is open, beside the map rather than over it: a sheet at its
 * peek on a phone, a panel on the left of the map on a desktop. Another place takes the same sheet.
 *
 * A problem at the place is reported in the same sheet, so the map stays in sight: tap what is
 * wrong, add a line or a photo, send. A place without usual problems leads to the form instead.
 */
export const AnnotationDetailsDrawer: React.FC<{
  closeDrawer: () => void;
  annotation: CampMapAnnotationPoint | CampMapAnnotationPolygon;
  locale: Locale;
  /** the map has its search, which stands at the top of the panel on a desktop */
  enableSearch?: boolean;
  /** where "Weg anzeigen" stays when the user is far away */
  campCenter?: [number, number];
}> = ({ closeDrawer, annotation, locale, enableSearch = false, campCenter }) => {
  const [snap, setSnap] = useState<SheetSnap>('peek');
  const [openStep, setOpenStep] = useState<{ placeId: string; step: ReportStep } | undefined>();
  // the row that led to the steps takes the focus back once they are left
  const [hasSteppedBack, setHasSteppedBack] = useState(false);
  // another place starts on its details, whatever was being reported at the one before
  if (openStep !== undefined && openStep.placeId !== annotation.id) {
    setOpenStep(undefined);
    setHasSteppedBack(false);
    setSnap('peek');
  }
  const step = openStep?.placeId === annotation.id ? openStep.step : undefined;
  const goTo = (next?: ReportStep): void => {
    setOpenStep(next === undefined ? undefined : { placeId: annotation.id, step: next });
    setHasSteppedBack(next === undefined);
    // a step is worth its full height, the details of the place start at their peek
    setSnap(next === undefined ? 'peek' : 'full');
  };
  const chooseProblem = (): void => goTo({ name: 'choose' });
  // a step is higher than the peek and would cover the place it is about
  useFlyToAnnotation(step === undefined ? undefined : annotation);

  const access = useForumAccess();
  const coordinates = reportCoordinatesOf(annotation);
  const takesReports =
    (annotation.enableSupportChat ?? true) && coordinates !== undefined && access !== 'off';
  const openReports = useOpenReports(annotation.id, takesReports && access === 'member');
  const problems = annotation.problems ?? [];
  const place = { id: annotation.id, title: annotation.title };

  const sheet = {
    modal: false,
    open: true,
    onOpenChange: (open: boolean): void => {
      if (!open) closeDrawer();
    },
    snap,
    onSnapChange: setSnap,
    // `useFlyToAnnotation` measures how much of the map this covers
    areaAttribute: ANNOTATION_DRAWER_ATTRIBUTE,
    dockedTop: enableSearch ? BELOW_MAP_SEARCH : undefined,
  } as const;

  if (step?.name === 'choose' && coordinates !== undefined) {
    return (
      <BottomSheet
        {...sheet}
        title={problemReportText.whatIsWrong[locale]}
        description={annotation.title}
        leading={<BackButton onClick={() => goTo()} locale={locale} />}
        contentKey={`${annotation.id}/choose`}
      >
        <ReportStepContent key="choose" label={problemReportText.whatIsWrong[locale]}>
          <ProblemChoice
            problems={problems}
            isReported={(problem) => openReports.some((post) => isAbout(post, problem))}
            onChoose={(problem) => goTo({ name: 'describe', problem })}
            formHref={composerHrefFor(coordinates, place, undefined, { report: true })}
            locale={locale}
          />
          <PrivateReportLink coordinates={coordinates} annotation={place} locale={locale} />
        </ReportStepContent>
      </BottomSheet>
    );
  }

  if (step?.name === 'describe' && coordinates !== undefined) {
    const { problem } = step;
    return (
      <BottomSheet
        {...sheet}
        title={problem.label}
        description={annotation.title}
        leading={<BackButton onClick={chooseProblem} locale={locale} />}
        contentKey={`${annotation.id}/${problem.id}`}
      >
        <ReportStepContent key={problem.id} label={problem.label}>
          <ProblemDetails
            problem={problem.label}
            reported={openReports.filter((post) => isAbout(post, problem))}
            coordinates={coordinates}
            annotationId={annotation.id}
            onSent={(report) =>
              // only while this report is still open: by now it can be another one, half written
              setOpenStep((current) =>
                current?.step === step
                  ? { placeId: annotation.id, step: { name: 'sent', problem, report } }
                  : current,
              )
            }
            onWrite={() => setSnap('full')}
            locale={locale}
          />
        </ReportStepContent>
      </BottomSheet>
    );
  }

  if (step?.name === 'sent') {
    return (
      <BottomSheet
        {...sheet}
        title={problemReportText.sent[locale]}
        contentKey={`${annotation.id}/sent`}
      >
        <ReportStepContent key="sent" label={problemReportText.sent[locale]}>
          <ProblemSent
            report={step.report}
            problem={step.problem.label}
            place={annotation.title}
            onDone={closeDrawer}
            locale={locale}
          />
        </ReportStepContent>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet {...sheet} title={annotation.title} contentKey={annotation.id}>
      <AnnotationDrawerHeader
        annotation={annotation}
        locale={locale}
        campCenter={campCenter}
        // at once: the map is fitted beside the sheet as it measures it next
        onShowWay={() => flushSync(() => setSnap('peek'))}
      >
        {takesReports && (
          <ReportEntry
            access={access}
            openReportCount={openReports.length}
            formHref={composerHrefFor(coordinates, place, undefined, { report: true })}
            onChooseProblem={problems.length > 0 ? chooseProblem : undefined}
            takesFocus={hasSteppedBack}
            locale={locale}
          />
        )}
      </AnnotationDrawerHeader>

      <AnnotationImagesSection images={annotation.images} locale={locale} />

      <AnnotationOpeningHoursSection openingHours={annotation.openingHours} locale={locale} />

      <AnnotationScheduleTableComponent locale={locale} placeId={annotation.id} />

      <AnnotationDescriptionSection description={annotation.description} />

      {takesReports && access === 'member' && (
        <OpenReportsSection
          posts={openReports}
          coordinates={coordinates}
          annotation={place}
          locale={locale}
        />
      )}
    </BottomSheet>
  );
};
