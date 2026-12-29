'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import { mutedClassName } from '@/features/concepts/components/concept-styles';
import { EditableText } from '@/features/concepts/components/editable-text';
import { InlineText } from '@/features/concepts/components/rich-text';
import { BACK_LABEL, isDecision, isTerminal, newTargets } from '@/features/concepts/markdown/flow';
import { conceptText } from '@/features/concepts/texts';
import type {
  ConceptBlock,
  ConceptCell,
  ConceptFlowAnswer,
  ConceptFlowBox,
  ConceptFlowStep,
} from '@/features/concepts/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/*
A flow is a grid: the steps are one below the other in the first column with an arrow between two of
them, the answers that lead to the side stand beside their question, and the last column is the
lane for the arrows back. Boxes and labels are text, so they are marked, commented on and changed
like the rest of the page. A `data-part` is what one click marks, see `partOf`: a box, an arrow
to the part behind it, or an arrow back from the part before it.
*/

const LINE = 'absolute border-[#7a877f]';
const DOWN = 'inset-y-0 left-[calc(50%-0.75px)] border-l-[1.5px]';
const LANE_WIDTH = 14;
/** The middle of the lane, from the right. */
const LANE = 'right-[6px]';

const partClassName = 'group-data-comment/flow:cursor-pointer';

const Head: React.FC<{ direction: 'right' | 'down' | 'left'; className: string }> = ({
  direction,
  className,
}) => (
  <svg
    viewBox="0 0 8 8"
    aria-hidden="true"
    className={cn(
      'absolute h-[8px] w-[8px] fill-[#7a877f]',
      direction === 'down' && 'rotate-90',
      direction === 'left' && 'rotate-180',
      className,
    )}
  >
    <path d="M0 0 8 4 0 8z" />
  </svg>
);

const Text: React.FC<{ cell: ConceptCell; topicKey: string; kind: 'line' | 'label' }> = ({
  cell,
  topicKey,
  kind,
}) => (
  <EditableText topicKey={topicKey} source={cell.source} kind={kind}>
    <InlineText nodes={cell.children} />
  </EditableText>
);

const Label: React.FC<{ cell: ConceptCell; topicKey: string }> = ({ cell, topicKey }) => (
  <p className="text-[13px] leading-[1.25] text-[#53655b]">
    <Text cell={cell} topicKey={topicKey} kind="label" />
  </p>
);

const Box: React.FC<{
  box: ConceptFlowBox;
  topicKey: string;
  shape?: 'question' | 'terminal' | undefined;
  className?: string;
}> = ({ box, topicKey, shape, className }) => (
  <div
    data-part="box"
    className={cn(
      partClassName,
      'relative flex min-h-[48px] min-w-0 flex-col justify-center text-center text-[14px] leading-[1.3] wrap-anywhere hyphens-auto text-[#53655b] group-data-comment/flow:hover:brightness-[0.97] [&_strong]:block [&_strong]:text-[#2f3a34]',
      shape === 'question'
        ? 'min-h-[60px] px-[22px] py-[10px] font-bold text-[#2f3a34]'
        : 'rounded-[9px] border border-[#cfd9d3] bg-white px-[7px] py-[6px]',
      shape === 'terminal' && 'border-[#dfe5e1] bg-[#f4f6f5]',
      shape !== 'question' && box.isAccent === true && 'border-[#47564c] bg-[#e6ece8]',
      className,
    )}
  >
    {shape === 'question' && (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={cn(
          'absolute inset-0 h-full w-full overflow-visible',
          box.isAccent === true ? 'fill-[#e6ece8] stroke-[#47564c]' : 'fill-white stroke-[#cfd9d3]',
        )}
      >
        <path d="M14 0H86L100 50 86 100H14L0 50Z" vectorEffect="non-scaling-stroke" />
      </svg>
    )}
    <p className="relative">
      <Text cell={box} topicKey={topicKey} kind="line" />
    </p>
  </div>
);

/** The answers that lead to the side, one below the other, on one line that leaves the question. */
const Answers: React.FC<{
  answers: ConceptFlowAnswer[];
  topicKey: string;
  row: number;
}> = ({ answers, topicKey, row }) => {
  const isForked = answers.length > 1;
  const lastBack = answers.findLastIndex(({ back }) => back !== undefined);
  return (
    <div
      className="relative col-start-2 -col-end-1 grid grid-cols-subgrid"
      style={{ gridRow: row }}
    >
      {isForked && <span className={cn(LINE, 'top-1/2 left-0 w-[9px] border-t-[1.5px]')} />}
      {answers.map(({ label, box, back }, index) => (
        <div key={index} className="relative col-span-full grid grid-cols-subgrid py-[4px]">
          {isForked && (
            <span
              className={cn(
                LINE,
                'left-[8px] border-l-[1.5px]',
                index === 0 ? 'top-1/2' : 'top-0',
                index === answers.length - 1 ? 'bottom-1/2' : 'bottom-0',
              )}
            />
          )}
          <div
            data-part="arrow"
            className={cn(
              partClassName,
              'relative grid min-w-[42px] grid-rows-[1fr_1fr] pr-[9px]',
              isForked ? 'pl-[13px]' : 'pl-[3px]',
            )}
          >
            <span
              className={cn(
                LINE,
                'top-1/2 right-[3px] border-t-[1.5px]',
                isForked ? 'left-[8px]' : 'left-0',
              )}
            />
            <Head direction="right" className="top-[calc(50%-3px)] right-0" />
            <div className="self-end pb-[3px]">
              <Label cell={label} topicKey={topicKey} />
            </div>
          </div>
          <Box box={box} topicKey={topicKey} className="self-center" />
          {index <= lastBack && (
            <div className="relative">
              {back !== undefined && (
                <span className={cn(LINE, LANE, 'top-1/2 left-0 border-t-[1.5px]')} />
              )}
              <span
                className={cn(
                  LINE,
                  LANE,
                  '-top-[4px] border-r-[1.5px]',
                  index === lastBack ? 'bottom-1/2' : '-bottom-[4px]',
                )}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

/** The arrow from the lane to the right of an earlier step, with its label and what a click marks. */
const WayBack: React.FC<{ from: number; to: number; label?: 'back' | 'box' | undefined }> = ({
  from,
  to,
  label,
}) => (
  <>
    <div
      {...(label === undefined ? {} : { 'data-part': label })}
      className={cn(
        'relative col-start-2 -col-end-1',
        // it lies on top of the arrow that has the label
        label === undefined ? 'pointer-events-none' : partClassName,
      )}
      style={{ gridRow: to }}
    >
      <Head direction="left" className="top-[calc(50%-3px)] left-0" />
      <span className={cn(LINE, LANE, 'top-1/2 left-[3px] border-t-[1.5px]')} />
      <span className={cn(LINE, LANE, 'top-1/2 bottom-0 border-r-[1.5px]')} />
      {label !== undefined && (
        <p className="absolute bottom-1/2 left-[12px] pb-[3px] text-[13px] leading-[1.25] text-[#53655b]">
          {BACK_LABEL}
        </p>
      )}
    </div>
    <div className="relative -col-start-2" style={{ gridRow: `${to + 1} / ${from}` }}>
      <span className={cn(LINE, LANE, 'inset-y-0 border-r-[1.5px]')} />
    </div>
  </>
);

/** What is free above or below a step, with the line that goes on through it. */
const Stem: React.FC<{ isShown: boolean }> = ({ isShown }) => (
  <span className="relative flex-1">{isShown && <span className={cn(LINE, DOWN)} />}</span>
);

const rowOf = (index: number): number => index * 2 + 1;

const Step: React.FC<{ steps: ConceptFlowStep[]; index: number; topicKey: string }> = ({
  steps,
  index,
  topicKey,
}) => {
  const step = steps[index];
  if (step === undefined) return;
  const { box, answers, next } = step;
  const row = rowOf(index);
  const labelled = newTargets(steps, index);
  const targets = new Set(answers.flatMap(({ back }) => (back === undefined ? [] : [back])));
  // only the last answer stands right before the label in the text
  const backPart = labelled.length === 1 && answers.at(-1)?.back === labelled[0] ? 'back' : 'box';
  const terminal = isTerminal(steps, index) ? 'terminal' : undefined;
  return (
    <li className="contents">
      {/* beside a high stack of answers the arrows reach up to the box in the middle */}
      <div className="col-start-1 flex flex-col" style={{ gridRow: row }}>
        <Stem isShown={index > 0} />
        <div className="relative">
          <Box box={box} topicKey={topicKey} shape={isDecision(step) ? 'question' : terminal} />
          {index > 0 && <Head direction="down" className="-top-[8px] left-[calc(50%-4px)]" />}
        </div>
        <Stem isShown={index < steps.length - 1} />
      </div>
      {answers.length > 0 && <Answers answers={answers} topicKey={topicKey} row={row} />}
      {[...targets].map((target) => (
        <WayBack
          key={target}
          from={row}
          to={rowOf(target)}
          label={labelled.includes(target) ? backPart : undefined}
        />
      ))}
      {index < steps.length - 1 && (
        <div
          data-part="arrow"
          className={cn(
            partClassName,
            'relative col-start-1 min-h-[28px] py-[6px] pl-[calc(50%+8px)]',
          )}
          style={{ gridRow: row + 1 }}
        >
          <span className={cn(LINE, DOWN)} />
          {next !== undefined && <Label cell={next} topicKey={topicKey} />}
        </div>
      )}
    </li>
  );
};

/** What happens step by step, with questions whose answers lead on, to the side or back. */
export const FlowBlock: React.FC<{
  block: Extract<ConceptBlock, { type: 'flow' }>;
  topicKey: string;
}> = ({ block: { steps }, topicKey }) => {
  const { page, editor } = useConcept();
  const canComment = !page.isReadOnly && !editor.isOn;
  const [hasAnswers, hasWayBack] = [
    steps.some((step) => isDecision(step)),
    steps.some(({ answers }) => answers.some(({ back }) => back !== undefined)),
  ];
  return (
    <div
      className="group/flow mx-auto my-[14px] max-w-[460px]"
      {...(canComment ? { 'data-comment': true } : {})}
    >
      <ol
        lang="de"
        className="grid"
        style={{
          gridTemplateColumns: hasAnswers
            ? `minmax(0, 1fr) fit-content(96px) minmax(0, 0.85fr) ${hasWayBack ? LANE_WIDTH : 0}px`
            : 'minmax(0, 260px)',
          justifyContent: 'center',
        }}
      >
        {steps.map((_, index) => (
          <Step key={index} steps={steps} index={index} topicKey={topicKey} />
        ))}
      </ol>
      {canComment && (
        <p data-label className={cn(mutedClassName, 'mt-[10px] text-center')}>
          {conceptText('flowHint', page.locale)}
        </p>
      )}
    </div>
  );
};
