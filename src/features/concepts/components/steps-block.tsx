'use client';

import { CommentPicture } from '@/features/concepts/components/comment-picture';
import { Blocks } from '@/features/concepts/components/rich-text';
import type { ConceptBlock } from '@/features/concepts/types';
import type React from 'react';

/** A wide screenshot with numbered marks, and what to do at each of them below. */
export const StepsBlock: React.FC<{
  block: Extract<ConceptBlock, { type: 'steps' }>;
  topicKey: string;
}> = ({ block, topicKey }) => (
  <>
    <Blocks blocks={block.intro} topicKey={topicKey} />
    <div className="my-[14px]">
      <CommentPicture
        picture={block.picture}
        marks={block.steps.flatMap(({ marks }, index) =>
          marks.map((mark) => ({ ...mark, number: index + 1 })),
        )}
      />
    </div>
    <ol className="mb-[10px]">
      {block.steps.map(({ children }, index) => (
        <li key={index} className="my-[7px] grid grid-cols-[22px_minmax(0,1fr)] gap-[10px]">
          <span
            aria-hidden="true"
            className="grid h-[22px] w-[22px] place-items-center rounded-full bg-[#003d8f] text-[13px] font-bold text-white"
          >
            {index + 1}
          </span>
          <div className="[&>:last-child]:mb-0">
            <Blocks blocks={children} topicKey={topicKey} />
          </div>
        </li>
      ))}
    </ol>
  </>
);
