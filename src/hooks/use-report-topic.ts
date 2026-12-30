import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { fillReportText, problemReportText } from '@/lib/problem-report-texts';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

interface ReportTopic {
  id: string;
  name: string;
}

export interface ReportTarget {
  /** the topics to choose from */
  topics: readonly ReportTopic[];
  /** the one the report goes to; missing until they are loaded, and for whoever is in none */
  topic: ReportTopic | undefined;
  chooseTopic: (topicId: string) => void;
  /** who will read the report, or what is missing to send it */
  hint: string;
  /** there is a topic to report to, and a connection */
  canReport: boolean;
}

/**
 * Where a report about a problem goes: the first topic of the user, or the one they choose.
 *
 * @param startTopicId - the topic to start on, like the one the map's reports are filtered by
 */
export const useReportTopic = (startTopicId?: string): ReportTarget => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const isOnline = useOnlineStatus();
  const { data: topics } = useQuery(trpc.forum.getForumTopicList.queryOptions({}));
  const { data: settings } = useQuery(trpc.forum.getForumSettings.queryOptions({}));
  const [chosenTopicId, setChosenTopicId] = useState(startTopicId);
  const topic = topics?.find(({ id }) => id === chosenTopicId) ?? topics?.[0];

  const hint = (): string => {
    if (!isOnline) return problemReportText.offline[locale];
    if (topic === undefined) return topics === undefined ? '' : problemReportText.noTopic[locale];
    const isModerated =
      !topic.isAdmin &&
      (topic.moderationRequired === true || settings?.moderationRequired === true);
    const text = isModerated ? problemReportText.visibilityModerated : problemReportText.visibility;
    return fillReportText(text[locale], { topic: topic.name });
  };

  return {
    topics: topics ?? [],
    topic,
    chooseTopic: setChosenTopicId,
    hint: hint(),
    canReport: isOnline && topic !== undefined,
  };
};
