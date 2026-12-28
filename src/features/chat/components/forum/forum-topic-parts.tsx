'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { Switch } from '@/components/ui/switch';
import type { ForumTopic } from '@/features/chat/api/forum/forum-queries';
import { forumText } from '@/features/chat/components/forum/forum-texts';
import { ForumTopicIconView } from '@/features/chat/components/forum/forum-topic-icon';
import { forumErrorTexts } from '@/lib/forum-error-texts';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { userErrorMessage } from '@/utils/user-error-message';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, History, Lock } from 'lucide-react';
import type React from 'react';
import type { RefObject } from 'react';
import { useState } from 'react';

/**
 * The head of a topic's feed: what it is for, who answers there, and the way to write its
 * Kernteam privately where editors allow it.
 */
export const TopicCard: React.FC<{
  topic: ForumTopic;
  locale: Locale;
  /** the bell of a participant or the settings of the Kernteam, top right */
  action?: React.ReactNode;
}> = ({ topic, locale, action }) => {
  const kernteam = topic.kernteamLabels ?? [];
  return (
    // compact, so the first posts show without scrolling: name, who answers, and the editors'
    // description in one line
    <Card className="flex flex-col">
      <div className="flex items-center gap-3 px-4 py-3">
        <ForumTopicIconView icon={topic.icon} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="font-heading text-heading text-[17px] leading-tight font-extrabold">
            {topic.name}
          </h1>
          {kernteam.length > 0 && (
            <p className="text-[13px] text-green-700">
              <span className="font-semibold text-green-800">{forumText.kernteam[locale]}:</span>{' '}
              {kernteam.join(', ')}
            </p>
          )}
          {topic.description !== null && topic.description !== '' && (
            <p className="truncate text-[13px] text-green-700">{topic.description}</p>
          )}
        </div>
        {action}
      </div>
      {topic.allowsPrivateConversations === true && (
        <ListRow
          href={`/app/forum/new?conversation=1&topic=${topic.id}`}
          className="border-line min-h-12 border-t py-0 text-[15px] font-semibold text-green-900"
        >
          <Lock className="h-[18px] w-[18px] text-green-700" aria-hidden="true" />
          <span className="flex-1">{forumText.privateReport[locale]}</span>
          <ChevronRight className="h-5 w-5 text-green-600" aria-hidden="true" />
        </ListRow>
      )}
    </Card>
  );
};

/**
 * What the Kernteam of a topic sets for itself: which pushes it gets, and the way to the
 * topic's protocol. Flags always push to the Kernteam and have no switch.
 */
export const TopicSettingsSheet: React.FC<{
  topic: ForumTopic;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: RefObject<HTMLElement | null>;
  locale: Locale;
}> = ({ topic, open, onOpenChange, anchor, locale }) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = (): void =>
    void queryClient.invalidateQueries(trpc.forum.getForumTopicList.pathFilter());
  const [error, setError] = useState<string | undefined>();
  const callbacks = {
    onMutate: (): void => setError(undefined),
    onError: (caught: unknown): void =>
      setError(userErrorMessage(caught, locale, forumErrorTexts, forumText.changeFailed)),
    onSettled: refresh,
  };
  const posts = useMutation(trpc.forum.updateForumTopicSubscription.mutationOptions(callbacks));
  const conversations = useMutation(
    trpc.forum.updateForumTopicConversationPush.mutationOptions(callbacks),
  );
  const conversationPush = topic.conversationPushOff !== true;

  return (
    <BottomSheet
      open={open}
      onOpenChange={(isOpen) => {
        setError(undefined);
        onOpenChange(isOpen);
      }}
      title={forumText.topicSettings[locale]}
      anchor={anchor}
    >
      <div className="flex flex-col gap-3 pb-2">
        <Card as="ul" divided>
          <li className="flex min-h-14 items-center gap-3 px-4 py-2.5">
            <span className="flex-1 text-[15px] font-semibold text-green-900">
              {forumText.newPostsPush[locale]}
            </span>
            <Switch
              checked={topic.subscribed}
              loading={posts.isPending}
              aria-label={forumText.newPostsPush[locale]}
              onCheckedChange={(checked) =>
                posts.mutate({ topicId: topic.id, subscribed: checked })
              }
            />
          </li>
          {topic.allowsPrivateConversations === true && (
            <li className="flex min-h-14 items-center gap-3 px-4 py-2.5">
              <span className="flex flex-1 flex-col">
                <span className="text-[15px] font-semibold text-green-900">
                  {forumText.conversationPush[locale]}
                </span>
                <span className="text-[13px] text-green-700">
                  {forumText.conversationPushExplain[locale]}
                </span>
              </span>
              <Switch
                checked={conversationPush}
                loading={conversations.isPending}
                aria-label={forumText.conversationPush[locale]}
                onCheckedChange={(checked) =>
                  conversations.mutate({ topicId: topic.id, enabled: checked })
                }
              />
            </li>
          )}
        </Card>
        {error !== undefined && (
          <p
            role="alert"
            className="bg-danger-soft text-danger-text rounded-xl px-3 py-2 text-[13px] font-medium"
          >
            {error}
          </p>
        )}
        <Card as="ul" divided>
          <li>
            <ListRow href={`/app/forum/topic/${topic.id}/protocol`}>
              <History className="h-5 w-5 text-green-700" aria-hidden="true" />
              <span className="flex-1 text-[15px] font-semibold text-green-900">
                {forumText.protocol[locale]}
              </span>
              <ChevronRight className="h-5 w-5 text-green-600" aria-hidden="true" />
            </ListRow>
          </li>
        </Card>
      </div>
    </BottomSheet>
  );
};
