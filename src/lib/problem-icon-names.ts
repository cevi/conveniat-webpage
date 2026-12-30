import type { StaticTranslationString } from '@/types/types';

/**
 * The symbols an editor can give a problem of a «Problemliste», by the name of their
 * `lucide-react` icon. `@/components/problem-icons` draws them.
 */
export const PROBLEM_ICON_LABELS = {
  DropletOff: { de: 'Kein Wasser', en: 'No water', fr: 'Pas d’eau' },
  Waves: { de: 'Überschwemmt oder verstopft', en: 'Flooded or blocked', fr: 'Inondé ou bouché' },
  Wrench: { de: 'Defekt', en: 'Broken', fr: 'Défectueux' },
  BrushCleaning: { de: 'Verschmutzt', en: 'Dirty', fr: 'Sale' },
  Trash2: { de: 'Abfall', en: 'Rubbish', fr: 'Déchets' },
  PackageOpen: { de: 'Leer oder aufgebraucht', en: 'Empty or used up', fr: 'Vide ou épuisé' },
  Footprints: { de: 'Boden matschig', en: 'Muddy ground', fr: 'Sol boueux' },
  ZapOff: { de: 'Kein Strom', en: 'No power', fr: 'Pas de courant' },
  LightbulbOff: { de: 'Kein Licht', en: 'No light', fr: 'Pas de lumière' },
  DoorClosed: { de: 'Tür oder geschlossen', en: 'Door or closed', fr: 'Porte ou fermé' },
  Tent: { de: 'Zelt', en: 'Tent', fr: 'Tente' },
  Signpost: { de: 'Beschilderung', en: 'Signs', fr: 'Signalisation' },
  Bug: { de: 'Insekten oder Tiere', en: 'Insects or animals', fr: 'Insectes ou animaux' },
  Volume2: { de: 'Lärm', en: 'Noise', fr: 'Bruit' },
  Hourglass: { de: 'Lange Wartezeit', en: 'Long wait', fr: 'Longue attente' },
  TriangleAlert: { de: 'Gefahr oder anderes', en: 'Danger or other', fr: 'Danger ou autre' },
} as const satisfies Record<string, StaticTranslationString>;

export type ProblemIconName = keyof typeof PROBLEM_ICON_LABELS;
