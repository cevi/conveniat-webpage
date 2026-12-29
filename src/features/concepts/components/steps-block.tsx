'use client';

import { CommentPicture } from '@/features/concepts/components/comment-picture';
import { useConcept } from '@/features/concepts/components/concept-context';
import { stepNumberClassName } from '@/features/concepts/components/concept-styles';
import { Blocks } from '@/features/concepts/components/rich-text';
import type { ConceptBlock } from '@/features/concepts/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** A screenshot with numbered marks, and what to do at each of them: below a wide one, beside a high one. */
export const StepsBlock: React.FC<{
  block: Extract<ConceptBlock, { type: 'steps' }>;
  topicKey: string;
}> = ({ block, topicKey }) => {
  const { width, height } = useConcept().page.dimensions[block.picture.key] ?? {
    width: 1,
    height: 1,
  };
  const isHigh = height > width;
  return (
    <>
      <Blocks blocks={block.intro} topicKey={topicKey} />
      <div
        className={cn(
          'my-[14px] grid gap-x-[26px] gap-y-[10px]',
          isHigh && 'md:grid-cols-[250px_minmax(0,1fr)]',
        )}
      >
        <div className={cn(isHigh && 'w-full max-w-[290px] max-sm:mx-auto')}>
          <CommentPicture
            picture={block.picture}
            marks={block.steps.flatMap(({ marks }, index) =>
              marks.map((mark) => ({ ...mark, number: index + 1 })),
            )}
          />
        </div>
        <ol>
          {block.steps.map(({ children }, index) => (
            <li
              key={index}
              className="my-[7px] grid grid-cols-[22px_minmax(0,1fr)] gap-[10px] first:mt-0"
            >
              <span aria-hidden="true" className={stepNumberClassName}>
                {index + 1}
              </span>
              <div className="[&>:last-child]:mb-0">
                <Blocks blocks={children} topicKey={topicKey} isLine />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
};
