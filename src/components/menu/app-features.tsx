import { APP_NAV_BAR_ICONS } from '@/components/footer/footer-nav-bar-menu-entries';
import type { AppFeaturesVariant } from '@/components/menu/app-feature-menu-item';
import { AppFeatureMenuItem } from '@/components/menu/app-feature-menu-item';
import { EinsatzzentraleMenuItem } from '@/components/menu/einsatzzentrale-menu-item';
import { MenuGroup } from '@/components/menu/menu-group';
import { StoryMenuItem } from '@/components/menu/story-menu-item';
import { WristbandsMenuItem } from '@/components/menu/wristbands-menu-item';
import { environmentVariables } from '@/config/environment-variables';
import {
  getAppFeatureFlagsCached,
  getAppMenuCached,
} from '@/features/payload-cms/api/cached-globals';
import type { AppMenuEntry, AppMenuEntryId, AppMenuGroup } from '@/features/payload-cms/app-menu';
import {
  APP_MENU_ENTRY_LABELS,
  APP_MENU_HEADINGS,
  appMenuGroupsOf,
} from '@/features/payload-cms/app-menu';
import {
  getURLForLinkField,
  openURLInNewTab,
} from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import { hasPermissionsForLinkField } from '@/features/payload-cms/payload-cms/utils/link-field-permissions';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import {
  Calendar,
  CalendarCheck2,
  ImageUp,
  Info,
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
import { Fragment } from 'react';

/** The entries everybody sees where their feature is on; the other ones ask who is reading. */
const PAGES = {
  schedule: { href: '/app/schedule', Icon: Calendar },
  map: { href: '/app/map', Icon: Map },
  helperShifts: { href: '/app/helper-portal', Icon: CalendarCheck2 },
  chat: { href: '/app/chat', Icon: MessageSquare },
  forum: { href: '/app/forum', Icon: LucideMessageCircleQuestion },
  upload: { href: '/app/upload-images', Icon: ImageUp },
  photoContest: { href: '/app/photo-contest', Icon: Trophy },
  emergency: { href: '/app/emergency', Icon: Siren, isEmergency: true },
  material: { href: '/app/material', Icon: Package },
  settings: { href: '/app/settings', Icon: Settings },
} as const satisfies Partial<
  Record<AppMenuEntryId, { href: string; Icon: LucideIcon; isEmergency?: boolean }>
>;

const filled = (text: string | null | undefined): string | undefined =>
  typeof text === 'string' && text.trim() !== '' ? text : undefined;

const headingOf = ({ heading, title }: AppMenuGroup, locale: Locale): string | undefined => {
  if (heading === 'none') return undefined;
  if (heading === 'custom') return filled(title);
  return APP_MENU_HEADINGS[heading][locale];
};

interface MenuContext {
  variant: AppFeaturesVariant;
  locale: Locale;
  flags: Awaited<ReturnType<typeof getAppFeatureFlagsCached>>;
  renderWebContent: ((title: string) => React.ReactNode) | undefined;
}

/** A link the editors added; left out while it leads nowhere or to a page the reader may not see. */
const renderOwnLink = async (
  entry: AppMenuEntry,
  { variant, locale }: MenuContext,
): Promise<React.ReactNode> => {
  const text = filled(entry.label);
  const href = getURLForLinkField(entry.linkField, locale);
  if (text === undefined || href === undefined) return undefined;
  if (!(await hasPermissionsForLinkField(entry.linkField))) return undefined;

  return (
    <AppFeatureMenuItem
      variant={variant}
      href={href}
      Icon={APP_NAV_BAR_ICONS[entry.icon ?? ''] ?? Info}
      text={text}
      openInNewTab={openURLInNewTab(entry.linkField)}
    />
  );
};

/** One entry of a group, or nothing where its feature is switched off. */
const renderEntry = async (entry: AppMenuEntry, context: MenuContext): Promise<React.ReactNode> => {
  if (entry.entry === 'link') return await renderOwnLink(entry, context);

  const { variant, locale, flags, renderWebContent } = context;
  const text = filled(entry.label) ?? APP_MENU_ENTRY_LABELS[entry.entry][locale];

  switch (entry.entry) {
    case 'webContent': {
      return renderWebContent?.(text);
    }
    case 'einsatzzentrale': {
      return <EinsatzzentraleMenuItem variant={variant} text={text} />;
    }
    case 'wristbands': {
      return (
        <WristbandsMenuItem
          variant={variant}
          text={text}
          enabled={environmentVariables.FEATURE_ENABLE_NFC_WRISTBANDS}
        />
      );
    }
    case 'story':
    case 'challenges': {
      return (
        <StoryMenuItem
          variant={variant}
          page={entry.entry}
          text={text}
          enabled={environmentVariables.FEATURE_ENABLE_STORY}
        />
      );
    }
    case 'helperShifts': {
      if (flags.helperShiftsEnabled === false) return undefined;
      break;
    }
    case 'forum': {
      if (flags.forumEnabled === false) return undefined;
      break;
    }
    case 'upload': {
      if (flags.imageUploadEnabled === false) return undefined;
      break;
    }
    case 'photoContest': {
      if (flags.photoContestEnabled === false) return undefined;
      break;
    }
    case 'material': {
      if (!environmentVariables.FEATURE_ENABLE_MATERIAL_MANAGEMENT) return undefined;
      break;
    }
    // No default
  }

  return <AppFeatureMenuItem variant={variant} text={text} {...PAGES[entry.entry]} />;
};

/**
 * The app's features in the groups of the app menu global, in the menu of a phone and as a
 * column of the desktop's.
 */
export const AppFeatures: React.FC<{
  locale: Locale;
  variant?: AppFeaturesVariant;
  /** renders the entries of the website; the desktop's menu has them in columns of their own */
  renderWebContent?: (title: string) => React.ReactNode;
}> = async ({ locale, variant = 'drawer', renderWebContent }) => {
  // `io()`, not `connection()`: both stop the build-time prerender before the DB read,
  // but `connection()` never resolves for a prefetch. This subtree holds the app feature
  // <Link>s, so a `connection()` here made every one of them permanently unprefetchable
  // and drove an endless runtime-prefetch retry loop.
  await io();
  const [{ groups }, flags] = await Promise.all([
    getAppMenuCached(locale),
    getAppFeatureFlagsCached(),
  ]);
  const context: MenuContext = { variant, locale, flags, renderWebContent };
  const renderedGroups = await Promise.all(
    appMenuGroupsOf(groups).map(async (group, groupIndex) => ({
      key: group.id ?? groupIndex,
      title: headingOf(group, locale),
      entries: await Promise.all(
        (group.entries ?? []).map(async (entry, entryIndex) => ({
          key: entry.id ?? entryIndex,
          content: await renderEntry(entry, context),
        })),
      ),
    })),
  );

  return (
    <div className={cn('flex flex-col', variant === 'drawer' ? 'gap-2.5' : 'gap-4')}>
      {renderedGroups.map(({ key, title, entries }) => (
        <MenuGroup key={key} variant={variant} title={title}>
          {entries.map((entry) => (
            <Fragment key={entry.key}>{entry.content}</Fragment>
          ))}
        </MenuGroup>
      ))}
    </div>
  );
};
