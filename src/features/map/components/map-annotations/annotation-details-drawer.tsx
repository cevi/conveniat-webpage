'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { SheetSnap } from '@/components/ui/peek-sheet';
import { AnnotationDrawerHeader } from '@/features/map/components/map-annotations/drawer-header';
import { AnnotationScheduleTableComponent } from '@/features/map/components/map-annotations/sections/annotation-schedule-table-component';
import { AnnotationDescriptionSection } from '@/features/map/components/map-annotations/sections/description-section';
import { AnnotationForumAndReportSection } from '@/features/map/components/map-annotations/sections/forum-and-report-section';
import { AnnotationImagesSection } from '@/features/map/components/map-annotations/sections/image-section';
import { AnnotationOpeningHoursSection } from '@/features/map/components/map-annotations/sections/opening-hours-section';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import {
  ANNOTATION_DRAWER_ATTRIBUTE,
  BELOW_MAP_SEARCH,
} from '@/features/map/utils/annotation-focus';
import type { Locale } from '@/types/types';
import type React from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';

/** Where a new report about the place goes: its position, or the first corner of an area. */
const reportCoordinatesOf = (
  annotation: CampMapAnnotationPoint | CampMapAnnotationPolygon,
): [number, number] | undefined => {
  if (!('geometry' in annotation)) return undefined;
  if (Array.isArray(annotation.geometry.coordinates[0])) return annotation.geometry.coordinates[0];
  return annotation.geometry.coordinates as [number, number];
};

/**
 * What the map knows of the place that is open, beside the map rather than over it: a sheet at its
 * peek on a phone, a panel on the left of the map on a desktop. Another place takes the same sheet.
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

  return (
    <BottomSheet
      modal={false}
      open
      onOpenChange={(open) => {
        if (!open) closeDrawer();
      }}
      title={annotation.title}
      snap={snap}
      onSnapChange={setSnap}
      contentKey={annotation.id}
      // `useFlyToAnnotation` measures how much of the map this covers
      areaAttribute={ANNOTATION_DRAWER_ATTRIBUTE}
      dockedTop={enableSearch ? BELOW_MAP_SEARCH : undefined}
    >
      <AnnotationDrawerHeader
        annotation={annotation}
        locale={locale}
        campCenter={campCenter}
        // at once: the map is fitted beside the sheet as it measures it next
        onShowWay={() => flushSync(() => setSnap('peek'))}
      />

      <AnnotationImagesSection images={annotation.images} locale={locale} />

      <AnnotationOpeningHoursSection openingHours={annotation.openingHours} locale={locale} />

      <AnnotationScheduleTableComponent locale={locale} placeId={annotation.id} />

      <AnnotationDescriptionSection description={annotation.description} />

      {(annotation.enableSupportChat ?? true) && (
        <AnnotationForumAndReportSection
          annotation={{ id: annotation.id, title: annotation.title }}
          coordinates={reportCoordinatesOf(annotation)}
        />
      )}
    </BottomSheet>
  );
};
