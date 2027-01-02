'use client';

import type { AppNavBarItem } from '@/components/footer/footer-nav-bar-menu-entries';
import {
  APP_NAV_BAR_ICONS,
  resolveAppNavBarEntries,
} from '@/components/footer/footer-nav-bar-menu-entries';
import { NavLink } from '@/components/footer/nav-link';
import type { RailPinFlags } from '@/components/footer/rail-pins';
import { RAIL_PINS, RailPins, useShownRailPins } from '@/components/footer/rail-pins';
import type { Config } from '@/features/payload-cms/payload-types';
import { useIsDesktop } from '@/hooks/use-is-desktop';
import { useKeyboardShrinksPage } from '@/hooks/use-keyboard-shrinks-page';
import { cn } from '@/utils/tailwindcss-override';
import { House } from 'lucide-react';
import { usePathname } from 'next/navigation';
import type React from 'react';
import { useMemo } from 'react';

export interface FooterAppNavBarProperties {
  locale: Config['locale'];
  items?: AppNavBarItem[] | undefined;
  /** on a desktop, a rail down the left edge instead of a bar along the bottom */
  railOnDesktop?: boolean;
  /** which pages the rail may pin on this deployment */
  railPinFlags?: RailPinFlags;
}

const NO_PIN_FLAGS: RailPinFlags = { materialEnabled: false, wristbandsEnabled: false };

export const FooterAppNavBar: React.FC<FooterAppNavBarProperties> = ({
  locale,
  items,
  railOnDesktop = false,
  railPinFlags = NO_PIN_FLAGS,
}) => {
  const pathname = usePathname();
  const keyboardShrinksPage = useKeyboardShrinksPage();
  const isDesktop = useIsDesktop();
  const pins = useShownRailPins(railPinFlags, railOnDesktop && isDesktop);

  const navItems = useMemo(() => {
    if (items && items.length > 0) return items;
    return resolveAppNavBarEntries(undefined, locale);
  }, [items, locale]);

  const shownPins = pins?.shown;
  const longestMatch = useMemo(() => {
    const pathnameWithoutLocale = pathname.replace(/^\/(de|en|fr)\/(.*)/, '/$2');
    const hrefs = [
      ...navItems.map((item) => item.href),
      ...(shownPins ?? []).map((id) => RAIL_PINS[id].href),
    ];
    return hrefs.reduce((accumulator, href) => {
      if (pathnameWithoutLocale.startsWith(href) && href.length > accumulator.length) {
        return href;
      }
      return accumulator;
    }, '');
  }, [navItems, pathname, shownPins]);

  return (
    <div
      className={cn(
        'fixed bottom-0 left-(--app-content-left) z-40 flex h-20 w-[calc(100dvw-var(--app-content-left))] border-t-2 border-gray-200 bg-[#f8fafc]',
        // In the Android app the keyboard shrinks the page, which would stand the bar on top of
        // it. A field may keep its focus after the keyboard closes, so both have to hold.
        keyboardShrinksPage && (railOnDesktop ? 'max-xl:typing:hidden' : 'typing:hidden'),
        // the rail is the free area's left margin, see --app-content-left in the app shell
        railOnDesktop &&
          'xl:top-(--app-content-top) xl:left-0 xl:h-auto xl:w-(--app-content-left) xl:border-t-0 xl:border-r-2',
      )}
    >
      <nav
        className={cn(
          // the sides stay narrow so the longest default name still fits on one line at 320 px
          'flex w-full items-center justify-around px-1',
          // pinned pages can make the rail taller than a low screen, so it scrolls
          railOnDesktop &&
            'xl:flex-col xl:justify-start xl:gap-2 xl:overflow-y-auto xl:px-0 xl:py-4',
        )}
      >
        {navItems.map((item) => {
          const IconComponent = APP_NAV_BAR_ICONS[item.iconName] ?? House;

          return (
            <NavLink
              key={`${item.href}-${item.label}`}
              href={item.href}
              icon={IconComponent}
              label={item.label}
              isCurrent={longestMatch === item.href}
              color={item.color}
              className={cn(railOnDesktop && 'xl:h-auto xl:w-full xl:flex-none')}
            />
          );
        })}
        {pins !== undefined && <RailPins locale={locale} pins={pins} currentHref={longestMatch} />}
      </nav>
    </div>
  );
};
