import type { ProblemIconName } from '@/lib/problem-icon-names';
import {
  BrushCleaning,
  Bug,
  DoorClosed,
  DropletOff,
  Footprints,
  Hourglass,
  LightbulbOff,
  type LucideIcon,
  PackageOpen,
  Signpost,
  Tent,
  Trash2,
  TriangleAlert,
  Volume2,
  Waves,
  Wrench,
  ZapOff,
} from 'lucide-react';

/** The symbol of a problem somebody can report at a place, by the name the editor chose. */
export const PROBLEM_ICONS: Record<ProblemIconName, LucideIcon> = {
  DropletOff,
  Waves,
  Wrench,
  BrushCleaning,
  Trash2,
  PackageOpen,
  Footprints,
  ZapOff,
  LightbulbOff,
  DoorClosed,
  Tent,
  Signpost,
  Bug,
  Volume2,
  Hourglass,
  TriangleAlert,
};

/**
 * The symbol for a name as it is stored; one this release does not know, from a newer or an
 * older one, gets the warning sign.
 */
export const problemIconOf = (name: string): LucideIcon =>
  Object.hasOwn(PROBLEM_ICONS, name) ? PROBLEM_ICONS[name as ProblemIconName] : TriangleAlert;
