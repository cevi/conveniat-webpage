'use client';

import { questionFeedback, useConcept } from '@/features/concepts/components/concept-context';
import { boxClassNames, labelClassNames } from '@/features/concepts/components/concept-styles';
import { questionAnchor } from '@/features/concepts/markdown/visible-topics';
import { conceptText } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** The state of every question, each a link to it. */
export const QuestionLinks: React.FC = () => {
  const context = useConcept();
  const { locale, topics } = context.page;
  const questions = topics
    .flatMap(({ blocks }) => blocks)
    .flatMap((block) => (block.type === 'question' ? [questionFeedback(context, block.key)] : []))
    .toSorted((one, other) => one.number - other.number);
  if (questions.length === 0) return;
  return (
    <nav
      aria-label={conceptText('questions', locale)}
      className="mt-[14px] flex flex-wrap items-center gap-[8px]"
    >
      <b className="font-bold">{conceptText('questions', locale)}</b>
      {questions.map(({ key, number, state }) => {
        const tone = state === 'closed' ? 'closed' : 'question';
        return (
          <a
            key={key}
            href={`#${questionAnchor(key)}`}
            className={cn(
              'inline-flex min-h-[44px] items-center rounded-full border px-[12px] text-[14px] font-semibold sm:min-h-[32px]',
              boxClassNames[tone],
              labelClassNames[tone],
            )}
          >
            {number} {conceptText(state, locale)}
          </a>
        );
      })}
    </nav>
  );
};
