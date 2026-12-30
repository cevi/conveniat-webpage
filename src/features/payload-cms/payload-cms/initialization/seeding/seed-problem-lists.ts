import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type { ProblemIconName } from '@/lib/problem-icon-names';
import type { Locale } from '@/types/types';
import type { Payload } from 'payload';

type Labels = Record<Locale, string>;

/** The symbol of the places a list is for, and its problems. */
const problemLists: {
  title: string;
  placeIcon: string;
  problems: { icon: ProblemIconName; label: Labels }[];
}[] = [
  {
    title: 'Trinkwasser',
    placeIcon: 'GlassWater',
    problems: [
      { icon: 'DropletOff', label: { de: 'Kein Wasser', en: 'No water', fr: 'Pas d’eau' } },
      { icon: 'Wrench', label: { de: 'Hahn defekt', en: 'Tap broken', fr: 'Robinet défectueux' } },
      { icon: 'Footprints', label: { de: 'Boden matschig', en: 'Muddy ground', fr: 'Sol boueux' } },
      { icon: 'BrushCleaning', label: { de: 'Verschmutzt', en: 'Dirty', fr: 'Sale' } },
      {
        icon: 'Waves',
        label: { de: 'Abfluss verstopft', en: 'Drain blocked', fr: 'Évier bouché' },
      },
    ],
  },
  {
    title: 'WC',
    placeIcon: 'Toilet',
    problems: [
      { icon: 'PackageOpen', label: { de: 'Kein Papier', en: 'No paper', fr: 'Plus de papier' } },
      { icon: 'Waves', label: { de: 'Verstopft', en: 'Blocked', fr: 'Bouché' } },
      { icon: 'BrushCleaning', label: { de: 'Verschmutzt', en: 'Dirty', fr: 'Sale' } },
      {
        icon: 'DropletOff',
        label: { de: 'Keine Seife', en: 'No soap', fr: 'Plus de savon' },
      },
      { icon: 'LightbulbOff', label: { de: 'Kein Licht', en: 'No light', fr: 'Pas de lumière' } },
    ],
  },
];

/**
 * Creates the lists of usual problems.
 *
 * @returns the id of each list, by the symbol of the places it is for
 */
export const seedProblemLists = async (payload: Payload): Promise<Map<string, string>> => {
  const listIds = new Map<string, string>();
  for (const { title, placeIcon, problems } of problemLists) {
    const created = await payload.create({
      collection: 'problem-lists',
      locale: LOCALE.DE,
      data: { title, problems: problems.map(({ icon, label }) => ({ icon, label: label.de })) },
      context: { disableRevalidation: true },
    });
    for (const locale of [LOCALE.EN, LOCALE.FR] as const) {
      await payload.update({
        collection: 'problem-lists',
        id: created.id,
        locale,
        // by their row ids, so each problem keeps its other languages
        data: {
          problems: problems.map(({ icon, label }, index) => ({
            id: created.problems[index]?.id ?? null,
            icon,
            label: label[locale],
          })),
        },
        context: { disableRevalidation: true },
      });
    }
    listIds.set(placeIcon, created.id);
  }
  return listIds;
};
