'use client';

import type { ReportTarget } from '@/hooks/use-report-topic';
import { fillReportText, problemReportText } from '@/lib/problem-report-texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useState } from 'react';

/** Which topic a report goes to, with the way to another one; nothing where there is only one. */
export const ReportTopicChoice: React.FC<{ target: ReportTarget; locale: Locale }> = ({
  target: { topics, topic, chooseTopic },
  locale,
}) => {
  const [isChoosing, setIsChoosing] = useState(false);
  if (topics.length < 2 || topic === undefined) return <></>;

  if (!isChoosing) {
    return (
      <div className="flex min-h-11 items-center gap-1 text-[14px] text-green-700">
        <span className="min-w-0 truncate">
          {problemReportText.goesTo[locale]}{' '}
          <span className="font-semibold text-green-900">
            {fillReportText(problemReportText.topicName[locale], { topic: topic.name })}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setIsChoosing(true)}
          className="focus-visible:focus-surface hover:bg-quiet -mr-2 ml-auto h-11 shrink-0 cursor-pointer rounded-xl px-2 text-[13px] font-semibold text-green-800"
        >
          {problemReportText.change[locale]}
        </button>
      </div>
    );
  }

  return (
    <fieldset>
      <legend className="text-[13px] font-semibold text-green-800">
        {problemReportText.goesTo[locale]}
      </legend>
      <div className="flex flex-wrap gap-x-1.5">
        {topics.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === topic.id}
            onClick={() => {
              chooseTopic(id);
              setIsChoosing(false);
            }}
            className="focus-visible:focus-surface flex h-11 max-w-full cursor-pointer items-center"
          >
            <span
              className={cn(
                'truncate rounded-md px-2.5 py-1.5 text-[13px] font-semibold',
                id === topic.id ? 'bg-conveniat-green text-white' : 'bg-chip text-green-800',
              )}
            >
              {name}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
};
