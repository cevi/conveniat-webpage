import type { PdfDocument, PdfRow, TextStyle } from '@/features/concepts/api/pdf-flow';
import { gap, heightOf } from '@/features/concepts/api/pdf-flow';
import { BACK_LABEL, isDecision, isTerminal } from '@/features/concepts/markdown/flow';
import type {
  ConceptCell,
  ConceptFlowBox,
  ConceptFlowStep,
  ConceptInline,
} from '@/features/concepts/types';

/*
A flow in the PDF, drawn like `flow-block.tsx` does on the page. Every step is a row with the arrow
below it, so a long flow is cut between two steps; an arrow back is drawn piece by piece.
*/

const MAIN = 180;
const SIDE = 150;
const GAP = 50;
const LANE = 12;
const LINE = '#7A877F';
const DARK = '#2F3A34';
const MUTED = '#53655B';
const ARROW_HEIGHT = 22;

type ToRows = (nodes: readonly ConceptInline[], width: number, style: TextStyle) => PdfRow[];

/** Bold text stands on a line of its own above the rest, as on the page. */
const linesOf = (
  toRows: ToRows,
  { children }: ConceptCell,
  width: number,
  bold: boolean,
): PdfRow[] =>
  children
    .reduce<ConceptInline[][]>((groups, node) => {
      const last = groups.at(-1);
      if (last === undefined || node.type === 'strong' || last.at(-1)?.type === 'strong') {
        groups.push([node]);
      } else last.push(node);
      return groups;
    }, [])
    .flatMap((nodes) =>
      toRows(nodes, width, {
        size: 9,
        color: bold || nodes[0]?.type === 'strong' ? DARK : MUTED,
        bold,
      }),
    );

const colorsOf = (box: ConceptFlowBox, shape?: 'question' | 'terminal'): [string, string] => {
  if (box.isAccent === true) return ['#E6ECE8', '#47564C'];
  return shape === 'terminal' ? ['#F4F6F5', '#DFE5E1'] : ['#FFFFFF', '#CFD9D3'];
};

/** The rows of a flow, one for every step. */
export const flowRows = (
  document_: PdfDocument,
  steps: readonly ConceptFlowStep[],
  toRows: ToRows,
): PdfRow[] => {
  const line = (...points: [number, number][]): void => {
    for (const [index, [x, y]] of points.entries()) {
      if (index === 0) document_.moveTo(x, y);
      else document_.lineTo(x, y);
    }
    document_.lineWidth(1).strokeColor(LINE).stroke();
  };
  const head = (x: number, y: number, dx: number, dy: number): void => {
    document_
      .moveTo(x, y)
      .lineTo(x - dx * 6 - dy * 3, y - dy * 6 - dx * 3)
      .lineTo(x - dx * 6 + dy * 3, y - dy * 6 + dx * 3)
      .closePath()
      .fill(LINE);
  };
  const label = (cell: ConceptCell, width: number): PdfRow[] =>
    toRows(cell.children, width, { size: 8, color: MUTED });
  const stack = (rows: readonly PdfRow[], x: number, y: number): void => {
    let top = y;
    for (const row of rows) {
      row.draw(x, top);
      top += row.height;
    }
  };

  const boxOf = (
    box: ConceptFlowBox,
    width: number,
    shape?: 'question' | 'terminal',
  ): { height: number; draw: (x: number, middle: number) => void } => {
    const inset = shape === 'question' ? 24 : 7;
    const rows = linesOf(toRows, box, width - 2 * inset, shape === 'question');
    const height = Math.max(shape === 'question' ? 38 : 30, heightOf(rows) + 12);
    return {
      height,
      draw: (x, middle): void => {
        const top = middle - height / 2;
        if (shape === 'question') {
          document_
            .moveTo(x + 18, top)
            .lineTo(x + width - 18, top)
            .lineTo(x + width, middle)
            .lineTo(x + width - 18, top + height)
            .lineTo(x + 18, top + height)
            .lineTo(x, middle)
            .closePath();
        } else document_.roundedRect(x, top, width, height, 6);
        const [fill, stroke] = colorsOf(box, shape);
        document_.lineWidth(0.8).fillAndStroke(fill, stroke);
        let textTop = middle - heightOf(rows) / 2;
        for (const row of rows) {
          row.draw(x + (width - (row.width ?? 0)) / 2, textTop);
          textTop += row.height;
        }
      },
    };
  };

  /** Whether an arrow back runs beside a step, without beginning or ending there. */
  const isPassed = (index: number): boolean =>
    steps.some(({ answers }, from) =>
      answers.some(({ back }) => back !== undefined && back < index && from > index),
    );
  const lane = MAIN + GAP + SIDE + LANE / 2;

  const rows = steps.map((step, index): PdfRow => {
    const terminal = isTerminal(steps, index) ? 'terminal' : undefined;
    const main = boxOf(step.box, MAIN, isDecision(step) ? 'question' : terminal);
    const answers = step.answers.map((answer) => ({
      ...answer,
      side: boxOf(answer.box, SIDE),
      label: label(answer.label, GAP - 16),
    }));
    // the label stands above the arrow, in the half of the answer
    const heights = answers.map(({ side, label: text }) =>
      Math.max(side.height, 2 * heightOf(text) + 4),
    );
    const space = 8;
    const sideHeight = heights.reduce((sum, height) => sum + height + space, 0) - space;
    const height = Math.max(main.height, sideHeight);
    const isLast = index === steps.length - 1;
    const next = step.next === undefined ? [] : label(step.next, MAIN / 2 - 8);
    const arrow = isLast ? 0 : Math.max(ARROW_HEIGHT, heightOf(next) + 8);
    const isTarget = steps.some(({ answers: some }) => some.some(({ back }) => back === index));
    const hasLaneBelow = isTarget || isPassed(index);

    return {
      height: height + arrow,
      draw: (left, y): void => {
        const middle = y + height / 2;
        const x = left + MAIN / 2;
        const right = left + MAIN;
        const laneX = left + lane;
        let top = middle - sideHeight / 2;
        const middles = heights.map((own) => {
          const at = top + own / 2;
          top += own + space;
          return at;
        });
        const [first = middle] = middles;
        const isForked = answers.length > 1;
        if (isForked) {
          line([right, middle], [right + 8, middle]);
          line([right + 8, first], [right + 8, middles.at(-1) ?? middle]);
        }
        for (const [at, { side, label: text, back }] of answers.entries()) {
          const own = middles[at] ?? middle;
          const start = right + (isForked ? 8 : 0);
          line([start, own], [right + GAP - 5, own]);
          head(right + GAP - 1, own, 1, 0);
          stack(text, start + 4, own - heightOf(text) - 1);
          side.draw(right + GAP, own);
          if (back !== undefined) line([right + GAP + SIDE, own], [laneX, own], [laneX, y]);
        }
        if (isPassed(index)) line([laneX, y], [laneX, y + height + arrow]);
        else if (hasLaneBelow) line([laneX, middle], [laneX, y + height + arrow]);
        if (isTarget) {
          line([right + 5, middle], [laneX, middle]);
          head(right + 1, middle, -1, 0);
          const text = label({ children: [{ type: 'text', value: BACK_LABEL }] }, GAP);
          stack(text, right + 10, middle - heightOf(text) - 1);
        }
        if (!isLast) {
          line([x, middle], [x, y + height + arrow]);
          stack(next, x + 6, y + height + (arrow - heightOf(next)) / 2 - 1);
        }
        if (index > 0) {
          const boxTop = middle - main.height / 2;
          line([x, y], [x, boxTop - 5]);
          head(x, boxTop - 1, 0, 1);
        }
        main.draw(left, middle);
      },
    };
  });
  return [gap(6), ...rows, gap(10)];
};
