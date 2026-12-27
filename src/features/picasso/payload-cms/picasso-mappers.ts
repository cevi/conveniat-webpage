import type {
  PicassoBlock as PayloadPicassoBlock,
  PicassoPlan as PayloadPicassoPlan,
} from '@/features/payload-cms/payload-types';
import type {
  CampDay,
  LocationCoordinates,
  MaterialItem,
  PicassoBlock,
  PicassoPlan,
} from '@/features/picasso/types';

export const resolvePlanId = (planField: PayloadPicassoBlock['plan']): string => {
  if (typeof planField === 'string') return planField;
  return planField.id;
};

export const mapPayloadBlockToDomain = (document: PayloadPicassoBlock): PicassoBlock => {
  const latitude = document.locationCoordinates?.latitude;
  const longitude = document.locationCoordinates?.longitude;
  const locationCoordinates: LocationCoordinates | undefined =
    typeof latitude === 'number' && typeof longitude === 'number'
      ? { latitude, longitude }
      : undefined;

  const materials: MaterialItem[] = (document.materials ?? []).map((item, index) => ({
    id: item.id ?? `material-${index}`,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    ...(item.notes ? { notes: item.notes } : {}),
  }));

  return {
    id: document.id,
    dayId: document.dayId,
    title: document.title,
    description: document.description ?? '',
    startTime: document.startTime,
    endTime: document.endTime,
    phase: document.phase,
    category: document.category,
    color: document.color,
    requiredStaff: document.requiredStaff,
    responsiblePerson: document.responsiblePerson ?? '',
    location: document.location ?? '',
    ...(locationCoordinates ? { locationCoordinates } : {}),
    materials,
    status: document.status,
    ...(document.notes ? { notes: document.notes } : {}),
  };
};

export const mapPayloadPlanToDomain = (
  planDocument: PayloadPicassoPlan,
  blockDocuments: PayloadPicassoBlock[],
): PicassoPlan => {
  const days: CampDay[] = (planDocument.days ?? []).map((day) => ({
    id: day.dayId,
    date: day.date,
    label: day.label,
    phase: day.phase,
    ...(day.notes ? { notes: day.notes } : {}),
  }));

  const blocks = blockDocuments
    .filter((blockDocument) => resolvePlanId(blockDocument.plan) === planDocument.id)
    .map((blockDocument) => mapPayloadBlockToDomain(blockDocument));

  return {
    id: planDocument.id,
    name: planDocument.name,
    location: planDocument.location ?? '',
    description: planDocument.description ?? '',
    startHour: planDocument.startHour,
    endHour: planDocument.endHour,
    defaultStaffPerBlock: planDocument.defaultStaffPerBlock,
    days,
    blocks,
    updatedAt: planDocument.updatedAt,
  };
};
