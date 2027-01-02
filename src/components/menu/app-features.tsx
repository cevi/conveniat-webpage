import type { AppFeaturesVariant } from '@/components/menu/app-feature-menu-item';
import { AppFeatureMenuItem } from '@/components/menu/app-feature-menu-item';
import { appFeaturesTitle } from '@/components/menu/app-features-title';
import { EinsatzzentraleMenuItem } from '@/components/menu/einsatzzentrale-menu-item';
import { StoryMenuItems } from '@/components/menu/story-menu-items';
import { WristbandsMenuItem } from '@/components/menu/wristbands-menu-item';
import { environmentVariables } from '@/config/environment-variables';
import { getAppFeatureFlagsCached } from '@/features/payload-cms/api/cached-globals';
import { APP_SCREEN_NAMES } from '@/lib/app-screen-names';
import type { Locale } from '@/types/types';
import {
  Calendar,
  CalendarCheck2,
  ImageUp,
  LucideMessageCircleQuestion,
  Map,
  MessageSquare,
  Package,
  Settings,
  Siren,
  Trophy,
} from 'lucide-react';
import { io } from 'next/cache';
import type React from 'react';

export const AppFeatures: React.FC<{
  locale: Locale;
  variant?: AppFeaturesVariant;
}> = async ({ locale, variant = 'drawer' }) => {
  // `io()`, not `connection()`: both stop the build-time prerender before the DB read,
  // but `connection()` never resolves for a prefetch. This subtree holds the app feature
  // <Link>s, so a `connection()` here made every one of them permanently unprefetchable
  // and drove an endless runtime-prefetch retry loop.
  await io();
  const featureFlags = await getAppFeatureFlagsCached();

  const items = (
    <>
      <AppFeatureMenuItem
        variant={variant}
        href="/app/chat"
        Icon={MessageSquare}
        text={APP_SCREEN_NAMES.chat[locale]}
      />
      {featureFlags.forumEnabled !== false && (
        <AppFeatureMenuItem
          variant={variant}
          href="/app/forum"
          Icon={LucideMessageCircleQuestion}
          text={APP_SCREEN_NAMES.forum[locale]}
        />
      )}
      <AppFeatureMenuItem
        variant={variant}
        href="/app/emergency"
        Icon={Siren}
        text={APP_SCREEN_NAMES.emergency[locale]}
      />
      <EinsatzzentraleMenuItem variant={variant} locale={locale} />
      <AppFeatureMenuItem
        variant={variant}
        href="/app/map"
        Icon={Map}
        text={APP_SCREEN_NAMES.map[locale]}
      />
      <AppFeatureMenuItem
        variant={variant}
        href="/app/schedule"
        Icon={Calendar}
        text={APP_SCREEN_NAMES.schedule[locale]}
      />
      {featureFlags.helperShiftsEnabled !== false && (
        <AppFeatureMenuItem
          variant={variant}
          href="/app/helper-portal"
          Icon={CalendarCheck2}
          text={APP_SCREEN_NAMES['helper-portal'][locale]}
        />
      )}
      {featureFlags.imageUploadEnabled !== false && (
        <AppFeatureMenuItem
          variant={variant}
          href="/app/upload-images"
          Icon={ImageUp}
          text={APP_SCREEN_NAMES['upload-images'][locale]}
        />
      )}
      {featureFlags.photoContestEnabled !== false && (
        <AppFeatureMenuItem
          variant={variant}
          href="/app/photo-contest"
          Icon={Trophy}
          text={APP_SCREEN_NAMES['photo-contest'][locale]}
        />
      )}
      <StoryMenuItems
        variant={variant}
        locale={locale}
        enabled={environmentVariables.FEATURE_ENABLE_STORY}
      />
      <WristbandsMenuItem
        variant={variant}
        locale={locale}
        enabled={environmentVariables.FEATURE_ENABLE_NFC_WRISTBANDS}
      />
      {environmentVariables.FEATURE_ENABLE_MATERIAL_MANAGEMENT && (
        <AppFeatureMenuItem
          variant={variant}
          href="/app/material"
          Icon={Package}
          text={APP_SCREEN_NAMES.material[locale]}
        />
      )}
      <AppFeatureMenuItem
        variant={variant}
        href="/app/settings"
        Icon={Settings}
        text={APP_SCREEN_NAMES.settings[locale]}
      />
    </>
  );

  if (variant === 'column') {
    return <div className="flex flex-col gap-0.5">{items}</div>;
  }

  return (
    <>
      <div className="py-6">
        <h3 className="text-conveniat-green mb-2 font-bold">{appFeaturesTitle[locale]}</h3>
        {items}
      </div>
      <hr className="border-t-2 text-gray-100" />
    </>
  );
};
