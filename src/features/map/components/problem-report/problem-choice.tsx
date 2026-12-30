'use client';

import { problemIconOf } from '@/components/problem-icons';
import { IconTile } from '@/components/ui/icon-tile';
import type { PlaceProblem } from '@/features/map/types/types';
import { problemReportText } from '@/lib/problem-report-texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Ellipsis } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

const tileClassName =
  'focus-visible:focus-surface border-line flex min-h-16 cursor-pointer items-center gap-2.5 rounded-[14px] border bg-white px-3 py-2 text-left transition-colors hover:border-green-300';

const tileLabelClassName =
  'block text-[14px] leading-[18px] font-semibold break-words hyphens-auto text-green-900';

/** The usual problems of a place as tiles to tap, and the form for anything else. */
export const ProblemChoice: React.FC<{
  problems: readonly PlaceProblem[];
  isReported: (problem: PlaceProblem) => boolean;
  onChoose: (problem: PlaceProblem) => void;
  /** where something that is not on the list is reported */
  formHref: string;
  locale: Locale;
}> = ({ problems, isReported, onChoose, formHref, locale }) => (
  <ul className="grid grid-cols-2 gap-2">
    {problems.map((problem) => (
      <li key={problem.id} className="grid">
        <button type="button" onClick={() => onChoose(problem)} className={tileClassName}>
          <IconTile icon={problemIconOf(problem.icon)} />
          <span className="min-w-0">
            <span className={tileLabelClassName}>{problem.label}</span>
            {isReported(problem) && (
              <span className="block text-[12px] leading-4 break-words hyphens-auto text-green-700">
                {problemReportText.alreadyReported[locale]}
              </span>
            )}
          </span>
        </button>
      </li>
    ))}
    <li className="grid">
      <Link href={formHref} className={tileClassName}>
        <IconTile icon={Ellipsis} />
        <span className={cn(tileLabelClassName, 'min-w-0')}>
          {problemReportText.somethingElse[locale]}
        </span>
      </Link>
    </li>
  </ul>
);
