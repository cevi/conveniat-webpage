import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';
import type { LucideProps } from 'lucide-react';
import {
  BriefcaseMedical,
  Flag,
  GlassWater,
  HelpCircle,
  Recycle,
  Tent,
  Theater,
  Toilet,
  Utensils,
} from 'lucide-react';
import type React from 'react';

/**
 * What an annotation shows when it names no icon, or names one this renderer does not know.
 *
 * Deliberately not the pin: the pin marks the annotation somebody is looking at, and a fallback
 * that reached for it would put that symbol on the map for annotations nobody selected.
 */
const UNSPECIFIED_ICON = Flag;

const ANNOTATION_ICONS: Record<string, React.ElementType<LucideProps>> = {
  Tent: Tent,
  Utensils: Utensils,
  Flag: Flag,
  HelpCircle: HelpCircle,
  Recycle: Recycle,
  GlassWater: GlassWater,
  Toilet: Toilet,
  Stage: Theater,
  BriefcaseMedical: BriefcaseMedical,
};

/**
 * The lucide icon an annotation is drawn with, falling back to a flag for a missing or unknown one.
 * @param icon the icon name stored on the annotation
 * @returns the icon component
 */
export const getAnnotationIcon = (
  icon: CampMapAnnotation['icon'] | undefined,
): React.ElementType<LucideProps> =>
  icon === undefined || icon === null
    ? UNSPECIFIED_ICON
    : (ANNOTATION_ICONS[icon] ?? UNSPECIFIED_ICON);
