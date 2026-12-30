'use client';

import { Button } from '@/components/ui/buttons/button';
import type { SentReport } from '@/features/map/components/problem-report/problem-details';
import { fillReportText, problemReportText } from '@/lib/problem-report-texts';
import type { Locale } from '@/types/types';
import Link from 'next/link';
import type React from 'react';

/** Says that a report arrived, with whom, and what comes next. */
export const ProblemSent: React.FC<{
  report: SentReport;
  problem: string;
  place: string;
  onDone: () => void;
  locale: Locale;
}> = ({ report, problem, place, onDone, locale }) => (
  <div>
    <p role="status" className="text-[15px] leading-[22px] text-green-900">
      {fillReportText(
        (report.isPending ? problemReportText.sentAtPlacePending : problemReportText.sentAtPlace)[
          locale
        ],
        { problem, place, topic: report.topicName },
      )}
    </p>
    <div className="mt-4 flex gap-2">
      <Button asChild variant="outlined" size="touch" className="flex-1">
        <Link href={`/app/forum/${report.postId}`}>{problemReportText.view[locale]}</Link>
      </Button>
      <Button variant="quiet" size="touch" onClick={onDone} className="flex-1">
        {problemReportText.done[locale]}
      </Button>
    </div>
  </div>
);
