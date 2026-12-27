import type {
  BlockCategory,
  CampDay,
  CampPhase,
  DaySummary,
  LocationCoordinates,
  MaterialSummary,
  PicassoBlock,
  PicassoPlan,
  ProjectSummary,
} from '@/features/picasso/types';

export const parseTimeToMinutes = (timeText: string): number => {
  const parts = timeText.split(':');
  const hours = Number(parts[0] ?? 0);
  const minutes = Number(parts[1] ?? 0);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return 0;
  return hours * 60 + minutes;
};

export const formatMinutesToTime = (totalMinutes: number): string => {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

export const getBlockDurationHours = (
  block: Pick<PicassoBlock, 'startTime' | 'endTime'>,
): number => {
  const durationMinutes = parseTimeToMinutes(block.endTime) - parseTimeToMinutes(block.startTime);
  return Math.max(0, durationMinutes / 60);
};

export const formatDateGerman = (isoDate: string): string => {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const dayNumber = Number(parts[2]);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(dayNumber)) return isoDate;
  const date = new Date(year, month - 1, dayNumber);
  const weekdays = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const weekday = weekdays[date.getDay()] ?? '';
  return `${weekday}, ${String(dayNumber).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`;
};

export const formatShortDate = (isoDate: string): string => {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.`;
};

export const generateDateRange = (startIso: string, endIso: string): string[] => {
  const startParts = startIso.split('-').map(Number);
  const endParts = endIso.split('-').map(Number);
  if (startParts.length !== 3 || endParts.length !== 3) return [];
  const start = new Date(startParts[0] ?? 2027, (startParts[1] ?? 1) - 1, startParts[2] ?? 1);
  const end = new Date(endParts[0] ?? 2027, (endParts[1] ?? 1) - 1, endParts[2] ?? 1);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];

  const dates: string[] = [];
  const cursor = new Date(start.getTime());
  let safetyCounter = 0;
  while (cursor <= end && safetyCounter < 60) {
    const year = cursor.getFullYear();
    const month = String(cursor.getMonth() + 1).padStart(2, '0');
    const dayNumber = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${year}-${month}-${dayNumber}`);
    cursor.setDate(cursor.getDate() + 1);
    safetyCounter += 1;
  }
  return dates;
};

/** Exact simultaneous peak staffing across overlapping blocks on one day (sweep-line). */
export const computePeakStaffForBlocks = (blocks: PicassoBlock[]): number => {
  const events: { minute: number; delta: number }[] = [];
  for (const block of blocks) {
    const startMinute = parseTimeToMinutes(block.startTime);
    const endMinute = parseTimeToMinutes(block.endTime);
    if (endMinute <= startMinute || block.requiredStaff <= 0) continue;
    events.push(
      { minute: startMinute, delta: block.requiredStaff },
      { minute: endMinute, delta: -block.requiredStaff },
    );
  }
  events.sort((first, second) => {
    if (first.minute !== second.minute) return first.minute - second.minute;
    return first.delta - second.delta;
  });

  let currentStaff = 0;
  let peakStaff = 0;
  for (const event of events) {
    currentStaff += event.delta;
    if (currentStaff > peakStaff) peakStaff = currentStaff;
  }
  return peakStaff;
};

export const computeDaySummary = (day: CampDay, allBlocks: PicassoBlock[]): DaySummary => {
  const dayBlocks = allBlocks.filter((block) => block.dayId === day.id);
  const peakStaff = computePeakStaffForBlocks(dayBlocks);
  let totalStaffSlots = 0;
  let totalPersonHours = 0;
  let totalBlockHours = 0;
  let materialCount = 0;
  let criticalCount = 0;
  const personSet = new Set<string>();

  for (const block of dayBlocks) {
    const duration = getBlockDurationHours(block);
    totalBlockHours += duration;
    totalStaffSlots += block.requiredStaff;
    totalPersonHours += duration * block.requiredStaff;
    materialCount += block.materials.length;
    if (block.status === 'kritisch') criticalCount += 1;
    if (block.responsiblePerson.trim() !== '') {
      personSet.add(block.responsiblePerson.trim());
    }
  }

  return {
    day,
    blockCount: dayBlocks.length,
    peakStaff,
    totalStaffSlots,
    totalPersonHours,
    totalBlockHours,
    responsiblePersons: [...personSet].sort((a, b) => a.localeCompare(b, 'de')),
    materialCount,
    criticalCount,
  };
};

export const computeMaterialSummaries = (plan: PicassoPlan): MaterialSummary[] => {
  const dayById = new Map(plan.days.map((day) => [day.id, day]));
  const grouped = new Map<string, MaterialSummary>();

  for (const block of plan.blocks) {
    const day = dayById.get(block.dayId);
    for (const item of block.materials) {
      const normalizedName = item.name.trim();
      if (!normalizedName) continue;
      const normalizedUnit = item.unit.trim() || 'Stk.';
      const key = `${normalizedName.toLowerCase()}__${normalizedUnit.toLowerCase()}`;
      const existing = grouped.get(key);
      const occurrence = {
        blockId: block.id,
        blockTitle: block.title,
        dayLabel: day?.label ?? 'Unbekannter Tag',
        dayDate: day?.date ?? '',
        quantity: item.quantity,
        ...(item.notes ? { notes: item.notes } : {}),
      };
      if (existing) {
        existing.totalQuantity += item.quantity;
        existing.occurrences.push(occurrence);
      } else {
        grouped.set(key, {
          key,
          name: normalizedName,
          unit: normalizedUnit,
          totalQuantity: item.quantity,
          occurrences: [occurrence],
        });
      }
    }
  }

  return [...grouped.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
};

export const computeProjectSummary = (plan: PicassoPlan): ProjectSummary => {
  const daySummaries = plan.days.map((day) => computeDaySummary(day, plan.blocks));
  const materialSummaries = computeMaterialSummaries(plan);

  let overallPeakStaff = 0;
  let peakStaffDayLabel = '–';
  let totalPersonHours = 0;
  let totalBlockHours = 0;
  let totalMaterialLines = 0;

  for (const summary of daySummaries) {
    totalPersonHours += summary.totalPersonHours;
    totalBlockHours += summary.totalBlockHours;
    totalMaterialLines += summary.materialCount;
    if (summary.peakStaff > overallPeakStaff) {
      overallPeakStaff = summary.peakStaff;
      peakStaffDayLabel = `${summary.day.label} (${formatShortDate(summary.day.date)})`;
    }
  }

  const byPhase: ProjectSummary['byPhase'] = {
    aufbau: { days: 0, blocks: 0, peakStaff: 0, personHours: 0 },
    lager: { days: 0, blocks: 0, peakStaff: 0, personHours: 0 },
    abbau: { days: 0, blocks: 0, peakStaff: 0, personHours: 0 },
  };

  for (const summary of daySummaries) {
    const phaseStats = byPhase[summary.day.phase];
    phaseStats.days += 1;
    phaseStats.blocks += summary.blockCount;
    phaseStats.personHours += summary.totalPersonHours;
    if (summary.peakStaff > phaseStats.peakStaff) {
      phaseStats.peakStaff = summary.peakStaff;
    }
  }

  const categories: BlockCategory[] = [
    'bau',
    'programm',
    'logistik',
    'verpflegung',
    'sicherheit',
    'leitung',
    'abbau',
    'reserve',
  ];
  const byCategory = Object.fromEntries(
    categories.map((category) => [category, { blocks: 0, personHours: 0, maxStaff: 0 }]),
  ) as ProjectSummary['byCategory'];

  const personMap = new Map<string, { blocks: number; personHours: number; dayIds: Set<string> }>();

  for (const block of plan.blocks) {
    const duration = getBlockDurationHours(block);
    const personHours = duration * block.requiredStaff;
    const categoryStats = byCategory[block.category];
    categoryStats.blocks += 1;
    categoryStats.personHours += personHours;
    if (block.requiredStaff > categoryStats.maxStaff) {
      categoryStats.maxStaff = block.requiredStaff;
    }

    const personName = block.responsiblePerson.trim() || 'Nicht zugewiesen';
    const existingPerson = personMap.get(personName);
    if (existingPerson) {
      existingPerson.blocks += 1;
      existingPerson.personHours += personHours;
      existingPerson.dayIds.add(block.dayId);
    } else {
      personMap.set(personName, {
        blocks: 1,
        personHours,
        dayIds: new Set([block.dayId]),
      });
    }
  }

  const byPerson = [...personMap.entries()]
    .map(([person, stats]) => ({
      person,
      blocks: stats.blocks,
      personHours: stats.personHours,
      days: stats.dayIds.size,
    }))
    .sort((a, b) => b.blocks - a.blocks || a.person.localeCompare(b.person, 'de'));

  const uniqueResponsiblePersons = [...personMap.keys()]
    .filter((name) => name !== 'Nicht zugewiesen')
    .sort((a, b) => a.localeCompare(b, 'de'));

  const phaseCounts: Record<CampPhase, number> = {
    aufbau: byPhase.aufbau.days,
    lager: byPhase.lager.days,
    abbau: byPhase.abbau.days,
  };

  return {
    totalDays: plan.days.length,
    aufbauDays: phaseCounts.aufbau,
    lagerDays: phaseCounts.lager,
    abbauDays: phaseCounts.abbau,
    totalBlocks: plan.blocks.length,
    overallPeakStaff,
    peakStaffDayLabel,
    totalPersonHours,
    totalBlockHours,
    uniqueResponsiblePersons,
    totalMaterialLines,
    byPhase,
    byCategory,
    byPerson,
    daySummaries,
    materialSummaries,
  };
};

/** Official Swisstopo approximation from WGS84 (latitude/longitude) to Swiss LV95 (E, N). */
export const wgs84ToLv95 = (coordinates: LocationCoordinates): { east: number; north: number } => {
  const latitudeSeconds = coordinates.latitude * 3600;
  const longitudeSeconds = coordinates.longitude * 3600;
  const phiPrime = (latitudeSeconds - 169_028.66) / 10_000;
  const lambdaPrime = (longitudeSeconds - 26_782.5) / 10_000;

  const east =
    2_600_072.37 +
    211_455.93 * lambdaPrime -
    10_938.51 * lambdaPrime * phiPrime -
    0.36 * lambdaPrime * phiPrime * phiPrime -
    44.54 * lambdaPrime * lambdaPrime * lambdaPrime;

  const north =
    1_200_147.07 +
    308_807.95 * phiPrime +
    3745.25 * lambdaPrime * lambdaPrime +
    76.63 * phiPrime * phiPrime -
    194.56 * lambdaPrime * lambdaPrime * phiPrime +
    119.79 * phiPrime * phiPrime * phiPrime;

  return { east: Math.round(east), north: Math.round(north) };
};

export const formatLv95 = (coordinates: LocationCoordinates): string => {
  const { east, north } = wgs84ToLv95(coordinates);
  return `${east.toLocaleString('de-CH')} / ${north.toLocaleString('de-CH')}`;
};

export const getSwisstopoMapUrl = (coordinates: LocationCoordinates): string => {
  const { east, north } = wgs84ToLv95(coordinates);
  return `https://map.geo.admin.ch/?lang=de&topic=ech&bgLayer=ch.swisstopo.pixelkarte-farbe&E=${east}&N=${north}&zoom=9&crosshair=marker`;
};

export const getContrastTextColor = (hexColor: string): '#ffffff' | '#171c19' => {
  const cleaned = hexColor.replace('#', '');
  if (cleaned.length !== 6) return '#ffffff';
  const red = Number.parseInt(cleaned.slice(0, 2), 16);
  const green = Number.parseInt(cleaned.slice(2, 4), 16);
  const blue = Number.parseInt(cleaned.slice(4, 6), 16);
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  return luminance > 0.62 ? '#171c19' : '#ffffff';
};
