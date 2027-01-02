'use client';

import type { AppFeaturesVariant } from '@/components/menu/app-feature-menu-item';
import { AppFeatureMenuItem } from '@/components/menu/app-feature-menu-item';
import { useLeaderAccess } from '@/hooks/use-leader-access';
import { BookOpen, Swords } from 'lucide-react';
import type React from 'react';

const storyPages = {
  story: { href: '/app/story', Icon: BookOpen },
  challenges: { href: '/app/challenges', Icon: Swords },
};

/**
 * The menu's way to the story or to the challenges, for Leitende only. The menu is rendered on
 * the server without the session, so the item asks itself, see `useLeaderAccess`.
 */
export const StoryMenuItem: React.FC<{
  variant: AppFeaturesVariant;
  page: keyof typeof storyPages;
  text: string;
  /** whether the deployment turned the story on, `FEATURE_ENABLE_STORY` */
  enabled: boolean;
}> = ({ variant, page, text, enabled }) => {
  if (!useLeaderAccess(enabled)) return <></>;
  return <AppFeatureMenuItem variant={variant} text={text} {...storyPages[page]} />;
};
