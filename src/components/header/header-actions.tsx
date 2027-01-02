'use client';

import { GetTheAppButton, useIsGetTheAppShown } from '@/components/get-the-app';
import { useHideHeader } from '@/components/header/hide-header-context';
import { useIsMobileMenuOpen } from '@/hooks/use-mobile-menu-navigation';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';

const HeaderActionsContext = createContext<ReactNode>(undefined);
const SetHeaderActionsContext = createContext<(actions: ReactNode) => void>(() => {});

/** Holds the buttons the current page shows on the right of the app header. */
export const HeaderActionsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [actions, setActions] = useState<ReactNode>();
  return (
    <SetHeaderActionsContext.Provider value={setActions}>
      <HeaderActionsContext.Provider value={actions}>{children}</HeaderActionsContext.Provider>
    </SetHeaderActionsContext.Provider>
  );
};

/**
 * Puts buttons on the right of the app header while the page is shown. A page that sets them,
 * even none, gets its title on the left next to the menu, the way the app's main pages have it.
 */
export const SetHeaderActions: React.FC<{ children?: ReactNode }> = ({ children }) => {
  const setActions = useContext(SetHeaderActionsContext);
  useEffect(() => {
    setActions(children ?? <></>);
  }, [children, setActions]);
  useEffect(() => (): void => setActions(undefined), [setActions]);
  return <></>;
};

/**
 * The title of the header: in the app on the left, next to the menu, with the page's buttons on
 * the right; on the website centred, unless a page brings buttons. `inlineOnDesktop` keeps both on
 * a desktop, right of the logo, where the website's menu takes the rest of the header.
 */
export const AppHeaderTitle: React.FC<{
  /** the page's title, see `PageTitle` */
  title: ReactNode;
  inAppDesign: boolean;
  inlineOnDesktop?: boolean;
  /** the website's top bar, whose menu takes the right of the header on a desktop */
  hiddenOnDesktop?: boolean;
}> = ({ title, inAppDesign, inlineOnDesktop = false, hiddenOnDesktop = false }) => {
  const actions = useContext(HeaderActionsContext);
  // in a browser, on the app's pages, the way to the app sits with the page's buttons
  const offersApp = useIsGetTheAppShown();
  const mobileMenuOpen = useIsMobileMenuOpen();
  // A page that hides the header, like the detail of a block, brings its own heading; the
  // header's title is then only the desktop's label, not a second page heading.
  const { hideHeader } = useHideHeader();
  const Title = hideHeader ? 'span' : 'h1';

  if (actions === undefined && !offersApp && !inAppDesign) {
    return (
      <span className="absolute top-[16px] left-0 flex w-full items-center justify-center font-['Montserrat'] text-[24px] leading-normal font-extrabold xl:hidden">
        {title}
      </span>
    );
  }

  // One row, so a long title ends where the page's buttons begin instead of running under them.
  // The app has the menu on the left; the website has its logo there and the menu on the right.
  return (
    <div
      className={cn(
        'pointer-events-none absolute top-0 right-2 left-[60px] z-[105] flex h-[60px] items-center gap-2',
        !inAppDesign && 'right-[56px] left-[112px] xl:right-2',
        hiddenOnDesktop && 'xl:hidden',
        // In the app the row holds the menu button next to this title, see `TopNavHeader`: below
        // xl the title joins that row instead of floating over it, so the space to the icon is a
        // gap in the row and not a fixed offset that the icon's rem padding outgrows.
        inlineOnDesktop && 'max-xl:static max-xl:min-w-0 max-xl:flex-1',
        inlineOnDesktop && 'xl:pointer-events-auto xl:static xl:ml-3 xl:h-10 xl:shrink-0 xl:gap-1',
      )}
    >
      {/* the page's heading: the title is what every app page is called. `truncate` clips to the
          line box, so the line height has to hold Montserrat's descenders (1.22em): with
          `leading-none` the "g" of Programm lost its tail. `font-heading`, not
          `font-['Montserrat']`, which tailwind-merge takes for a weight and drops. */}
      <Title
        className={cn(
          'font-heading min-w-0 flex-1 truncate text-[22px] leading-tight font-extrabold xl:hidden',
          // in place of the brand's name, in its green, size and weight; a page without a name
          // of its own is titled with the brand's name anyway
          inlineOnDesktop &&
            'xl:text-conveniat-green xl:block xl:max-w-64 xl:flex-none xl:text-xl xl:tracking-tight',
        )}
      >
        {title}
      </Title>
      {/* The open menu makes everything outside its dialog inert, the header included, which
          stays in sight above it: the buttons would show but do nothing. Hidden, not unmounted,
          so a page's button keeps its state. */}
      <div
        className={cn(
          'pointer-events-auto ml-auto flex shrink-0 items-center',
          mobileMenuOpen && 'hidden',
        )}
      >
        {actions}
        <GetTheAppButton />
      </div>
    </div>
  );
};
