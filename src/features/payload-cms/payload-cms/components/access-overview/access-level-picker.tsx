'use client';

import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import {
  accessGrantTexts,
  levelLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** What each level opens, in the words of the person who picks it. Undefined is no access. */
export const AccessLevelPicker = <Level extends AccessLevel | undefined>({
  levels,
  disabled = [],
  level,
  onChange,
  locale,
}: {
  levels: readonly Level[];
  /** Levels that cannot be picked, because a role of the group already gives them. */
  disabled?: readonly (AccessLevel | undefined)[];
  level: Level;
  onChange: (level: Level) => void;
  locale: Locale;
}): React.ReactElement => (
  <div className="flex flex-col gap-2">
    {levels.map((candidate) => (
      <button
        key={candidate ?? 'none'}
        type="button"
        aria-pressed={level === candidate}
        disabled={disabled.includes(candidate)}
        onClick={() => onChange(candidate)}
        className={cn(
          'cursor-pointer rounded-sm border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) px-3 py-2 text-left text-(--theme-elevation-800) disabled:cursor-not-allowed disabled:opacity-50',
          { 'border-(--theme-elevation-900) bg-(--theme-elevation-100)': level === candidate },
        )}
      >
        <span className="block font-semibold">
          {(candidate === undefined ? texts.noAccess : levelLabels[candidate])[locale]}
        </span>
        <span className="block text-xs text-(--theme-elevation-600)">
          {
            (candidate === undefined
              ? accessGrantTexts.noAccessHint
              : accessGrantTexts.levelHints[candidate])[locale]
          }
        </span>
      </button>
    ))}
  </div>
);
