import type { EmergencyCard } from '@/features/payload-cms/payload-types';
import type { StaticTranslationString } from '@/types/types';

/**
 * The sections of the emergency page, top to bottom. The editor picks one by the same words the
 * app shows above it. The values sort like the page, so the list in the admin panel does too.
 */
export const EMERGENCY_CARD_SECTIONS = [
  { value: 'call', label: { de: 'Anrufen', en: 'Call', fr: 'Appeler' } },
  { value: 'guide', label: { de: 'Was tun?', en: 'What to do', fr: 'Que faire ?' } },
  {
    value: 'info',
    label: {
      de: 'Infos und Lagerregeln',
      en: 'Info and camp rules',
      fr: 'Infos et règles du camp',
    },
  },
] as const satisfies readonly {
  value: EmergencyCard['section'];
  label: StaticTranslationString;
}[];
