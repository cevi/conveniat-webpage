export type CampPhase = 'aufbau' | 'lager' | 'abbau';

export type BlockCategory =
  'bau' | 'programm' | 'logistik' | 'verpflegung' | 'sicherheit' | 'leitung' | 'abbau' | 'reserve';

export type BlockStatus = 'geplant' | 'bestaetigt' | 'kritisch' | 'erledigt';

export interface MaterialItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  notes?: string;
}

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
}

export interface CampDay {
  id: string;
  date: string;
  label: string;
  phase: CampPhase;
  notes?: string;
}

export interface PicassoBlock {
  id: string;
  dayId: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  phase: CampPhase;
  category: BlockCategory;
  color: string;
  requiredStaff: number;
  responsiblePerson: string;
  location: string;
  locationCoordinates?: LocationCoordinates;
  materials: MaterialItem[];
  status: BlockStatus;
  notes?: string;
}

export interface PicassoPlan {
  id: string;
  name: string;
  location: string;
  description: string;
  startHour: number;
  endHour: number;
  defaultStaffPerBlock: number;
  days: CampDay[];
  blocks: PicassoBlock[];
  updatedAt?: string;
}

export interface DaySummary {
  day: CampDay;
  blockCount: number;
  peakStaff: number;
  totalStaffSlots: number;
  totalPersonHours: number;
  totalBlockHours: number;
  responsiblePersons: string[];
  materialCount: number;
  criticalCount: number;
}

export interface MaterialSummary {
  key: string;
  name: string;
  unit: string;
  totalQuantity: number;
  occurrences: {
    blockId: string;
    blockTitle: string;
    dayLabel: string;
    dayDate: string;
    quantity: number;
    notes?: string;
  }[];
}

export interface ProjectSummary {
  totalDays: number;
  aufbauDays: number;
  lagerDays: number;
  abbauDays: number;
  totalBlocks: number;
  overallPeakStaff: number;
  peakStaffDayLabel: string;
  totalPersonHours: number;
  totalBlockHours: number;
  uniqueResponsiblePersons: string[];
  totalMaterialLines: number;
  byPhase: Record<
    CampPhase,
    {
      days: number;
      blocks: number;
      peakStaff: number;
      personHours: number;
    }
  >;
  byCategory: Record<
    BlockCategory,
    {
      blocks: number;
      personHours: number;
      maxStaff: number;
    }
  >;
  byPerson: {
    person: string;
    blocks: number;
    personHours: number;
    days: number;
  }[];
  daySummaries: DaySummary[];
  materialSummaries: MaterialSummary[];
}
