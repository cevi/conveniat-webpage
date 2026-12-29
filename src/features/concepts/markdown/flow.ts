import type { ConceptCell, ConceptFlowStep } from '@/features/concepts/types';

/** What the page writes on an arrow that leads back, a part of the text like the other labels. */
export const BACK_LABEL = 'zurück';

const BACK_CELL: ConceptCell = { children: [{ type: 'text', value: BACK_LABEL }] };

/** Whether a step asks something, so that its answers lead on. */
export const isDecision = ({ answers }: ConceptFlowStep): boolean => answers.length > 0;

/** Whether a step is where a flow begins or ends. */
export const isTerminal = (steps: readonly ConceptFlowStep[], index: number): boolean =>
  index === 0 || index === steps.length - 1;

/** The earlier steps a question is the first to lead back to. The first arrow has the label. */
export const newTargets = (steps: readonly ConceptFlowStep[], index: number): number[] => {
  const targetsOf = (some: readonly ConceptFlowStep[]): number[] =>
    some.flatMap(({ answers }) =>
      answers.flatMap(({ back }) => (back === undefined ? [] : [back])),
    );
  const known = new Set(targetsOf(steps.slice(0, index)));
  return [...new Set(targetsOf(steps.slice(index, index + 1)))].filter(
    (target) => !known.has(target),
  );
};

/** Every text of a flow in the order the page has it, whatever the order of its answers is. */
export const flowCells = (steps: readonly ConceptFlowStep[]): ConceptCell[] =>
  steps.flatMap(({ box, answers, next }, index) => [
    box,
    ...answers.flatMap((answer) => [answer.label, answer.box]),
    ...newTargets(steps, index).map(() => BACK_CELL),
    ...(next === undefined ? [] : [next]),
  ]);

/** What of a flow is more than its texts: its boxes and where the arrows lead. */
export const flowShape = (steps: readonly ConceptFlowStep[]): unknown[] =>
  steps.map(({ box, answers, next }) => [
    box.isAccent === true,
    next !== undefined,
    ...answers.map((answer) => [answer.box.isAccent === true, answer.back ?? null]),
  ]);
