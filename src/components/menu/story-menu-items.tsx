'use client';

import type { AppFeaturesVariant } from '@/components/menu/app-feature-menu-item';
import { AppFeatureMenuItem } from '@/components/menu/app-feature-menu-item';
import { useLeaderAccess } from '@/hooks/use-leader-access';
import { APP_SCREEN_NAMES } from '@/lib/app-screen-names';
import type { Locale } from '@/types/types';
import { BookOpen, Swords } from 'lucide-react';
import type React from 'react';

/**
 * The menu's ways to the story and the challenges, for Leitende only. The menu is rendered on
 * the server without the session, so the items ask themselves, see `useLeaderAccess`.
 */
export const StoryMenuItems: React.FC<{
  variant: AppFeaturesVariant;
  locale: Locale;
  /** whether the deployment turned the story on, `FEATURE_ENABLE_STORY` */
  enabled: boolean;
}> = ({ variant, locale, enabled }) => {
  if (!useLeaderAccess(enabled)) return <></>;
  return (
    <>
      <AppFeatureMenuItem
        variant={variant}
        href="/app/story"
        Icon={BookOpen}
        text={APP_SCREEN_NAMES.story[locale]}
      />
      <AppFeatureMenuItem
        variant={variant}
        href="/app/challenges"
        Icon={Swords}
        text={APP_SCREEN_NAMES.challenges[locale]}
      />
    </>
  );
};
