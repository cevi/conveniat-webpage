import type { EmergencyCardDto } from '@/features/emergency/api/emergency-card-dto';

type AddedField = 'section' | 'icon' | 'phoneNumbers';

/**
 * A card as the page may get it. A phone restores the query cache a previous release persisted, and
 * its cards know neither a section nor an icon nor numbers.
 */
export type CachedEmergencyCard = Omit<EmergencyCardDto, AddedField> &
  Partial<Pick<EmergencyCardDto, AddedField>>;

/** The section a card stands in; one without a section, or with an unknown one, is among the infos. */
export const sectionOf = ({ section }: CachedEmergencyCard): EmergencyCardDto['section'] =>
  section === 'call' || section === 'guide' ? section : 'info';
