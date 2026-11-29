/**
 * Who a Hof is made of, according to the Teilnahmeprognose: the form the Abteilungen filled in
 * asks for a name and a region in free text and a dropdown, and knows nothing of the Höfe that
 * were formed later. This file turns its answers into Abteilungen and finds the Hof of each.
 */

/** The regions in the order the report falls back to, keyed by the values of the form. */
export const REGION_LABELS = {
  region_basel: 'Basel',
  region_zuerich: 'Zürich',
  region_ws: 'Winterthur-Schaffhausen',
  ag_so_lu_zg: 'AG-SO-LU-ZG',
  region_bern: 'Bern',
  region_ostschweiz: 'Ostschweiz',
  uc: 'Romandie (UC)',
} as const;

export type RegionKey = keyof typeof REGION_LABELS;

/** Where Höfe nobody could place are counted, so the totals still add up. */
export const WITHOUT_REGION = 'none';

export type ReportRegionKey = RegionKey | typeof WITHOUT_REGION;

export const isRegionKey = (value: string): value is RegionKey =>
  Object.hasOwn(REGION_LABELS, value);

/** A Hof as the report needs it. */
export interface ReportHof {
  id: string;
  name: string;
  groupId: string;
  eventIds: string[];
}

/** One answer to the Teilnahmeprognose. */
export interface ForecastAnswer {
  name: string;
  region: string;
  persons: number;
  submittedAt: Date;
  /** The Hof an editor linked the answer to by hand, which beats any guess from the name. */
  hofId: string | undefined;
}

export interface ForecastAbteilung {
  name: string;
  region: RegionKey;
  persons: number;
  submittedAt: Date;
  hofId: string | undefined;
}

/** Words that say what a group is, not which one it is. */
const GENERIC_WORDS = new Set(['cevi', 'jungschar', 'jungschi', 'verein', 'zh', 'ag', 'be']);

const tokensOf = (name: string): Set<string> =>
  new Set(
    (
      name
        .toLowerCase()
        .normalize('NFD')
        .replaceAll(/\p{M}/gu, '')
        .match(/[\p{L}\p{N}]+/gu) ?? []
    ).filter((word) => !GENERIC_WORDS.has(word) && (word.length > 1 || /\d/.test(word))),
  );

/**
 * How much two names have to share. "Cevi Hirzel-Schönenberg-Hütten" is the "Hirzel" of a Hof
 * and reaches a third; a single common word out of four does not.
 */
const MIN_OVERLAP = 0.3;

/** The Hof an Abteilung belongs to by its name; a Hof joins its Abteilungen with a plus. */
export function findHofByName(name: string, hoefe: readonly ReportHof[]): ReportHof | undefined {
  const wanted = tokensOf(name);
  let best: { hof: ReportHof; overlap: number } | undefined;
  for (const hof of hoefe) {
    for (const part of hof.name.split('+')) {
      const partTokens = tokensOf(part);
      const union = wanted.union(partTokens).size;
      const overlap = union === 0 ? 0 : wanted.intersection(partTokens).size / union;
      if (overlap >= MIN_OVERLAP && overlap > (best?.overlap ?? 0)) best = { hof, overlap };
    }
  }
  return best?.hof;
}

/**
 * The Abteilungen behind the answers. An Abteilung that answered twice counts with its newest
 * answer; an answer without a region is not an Abteilung of the camp.
 */
export function abteilungenOf(
  answers: readonly ForecastAnswer[],
  hoefe: readonly ReportHof[],
): ForecastAbteilung[] {
  const newestFirst = answers.toSorted((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
  const byName = new Map<string, ForecastAbteilung>();
  for (const answer of newestFirst) {
    if (!isRegionKey(answer.region)) continue;
    const key = [...tokensOf(answer.name)].toSorted((a, b) => a.localeCompare(b)).join(' ');
    if (byName.has(key)) continue;
    byName.set(key, {
      name: answer.name.trim(),
      region: answer.region,
      persons: answer.persons,
      submittedAt: answer.submittedAt,
      hofId: answer.hofId ?? findHofByName(answer.name, hoefe)?.id,
    });
  }
  return [...byName.values()];
}
