'use client';

import { ForumComposer } from '@/features/chat/components/forum/forum-composer';
import { ProblemReportForm } from '@/features/chat/components/forum/problem-report-form';
import { useSearchParams } from 'next/navigation';
import type React from 'react';
import { useState } from 'react';

/**
 * Writing a new post: the short form for a problem somebody reports at a place of the map, else
 * the composer with everything the forum offers.
 */
export const NewForumPost: React.FC = () => {
  const parameters = useSearchParams();
  // Next.js keeps the page of a report that was sent, with what was typed and the id of its
  // post: the next report starts on a fresh one
  const [sentReports, setSentReports] = useState(0);
  const isReport = parameters.get('report') === '1' && parameters.get('private') !== '1';
  return isReport ? (
    <ProblemReportForm key={sentReports} onSent={() => setSentReports((count) => count + 1)} />
  ) : (
    <ForumComposer />
  );
};
