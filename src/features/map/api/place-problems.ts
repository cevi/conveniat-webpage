import type { PlaceProblem } from '@/features/map/types/types';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type { Payload } from 'payload';

/** Far more kinds of places than the camp has. */
const LIMIT = 100;

/** A problem as `locale: 'all'` returns it: a localized field holds its text per language. */
interface StoredProblem {
  id?: string | null;
  label?: Partial<Record<Locale, string | null>> | null;
  icon?: string | null;
}

const toPlaceProblem = (
  { id, label, icon }: StoredProblem,
  index: number,
  locale: Locale,
): PlaceProblem | undefined => {
  const allLabels = i18nConfig.locales
    .map((candidate) => label?.[candidate as Locale]?.trim() ?? '')
    .filter((text) => text !== '');
  // not translated yet, a problem keeps its German name
  const shown = label?.[locale]?.trim() || label?.de?.trim() || allLabels[0];
  if (shown === undefined) return undefined;
  return { id: id ?? String(index), label: shown, icon: icon ?? '', allLabels };
};

/**
 * The problems of every «Problemliste», by the id of the list a place points at.
 *
 * @param locale - the language the problems are shown in; German where one is not translated
 */
export const loadPlaceProblems = async (
  payload: Payload,
  locale: Locale,
): Promise<Map<string, PlaceProblem[]>> => {
  // read on the server for every visitor: the map shows the problems to everybody
  const lists = await payload.find({
    collection: 'problem-lists',
    limit: LIMIT,
    depth: 0,
    overrideAccess: true,
    locale: 'all',
    select: { problems: true },
  });
  return new Map(
    lists.docs.map((list) => [
      list.id,
      (list.problems as unknown as StoredProblem[]).flatMap(
        (problem, index) => toPlaceProblem(problem, index, locale) ?? [],
      ),
    ]),
  );
};
