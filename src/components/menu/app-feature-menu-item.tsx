import { AppFeatureLink } from '@/components/menu/app-feature-link';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import type React from 'react';

/** in the menu drawer of a phone, or as a column of the menu the desktop's header opens */
export type AppFeaturesVariant = 'drawer' | 'column';

interface AppFeatureMenuItemProperties {
  href: string;
  Icon: LucideIcon;
  text: string;
  openInNewTab?: boolean;
  /** red, for the way to the emergency information */
  isEmergency?: boolean;
}

const itemClassName: Record<AppFeaturesVariant, string> = {
  drawer:
    'closeNavOnClick hover:bg-quiet group-focus-visible/feature:focus-row text-heading relative flex min-h-[44px] items-center gap-3 px-4 py-2 text-[15px] leading-snug font-semibold [&_svg]:shrink-0',
  // like the links of the website's columns next to it
  column:
    'hover:bg-tint text-heading flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-[16px] leading-snug font-semibold [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-green-500 group-aria-[current=page]/feature:bg-conveniat-green group-aria-[current=page]/feature:text-white group-aria-[current=page]/feature:[&_svg]:text-white',
};

const emergencyClassName: Record<AppFeaturesVariant, string> = {
  drawer: 'text-danger',
  column: 'text-danger [&_svg]:text-danger',
};

/** One link of the app's features in the menu. */
export const AppFeatureMenuItem: React.FC<
  AppFeatureMenuItemProperties & { variant: AppFeaturesVariant }
> = ({ href, Icon, text, openInNewTab = false, isEmergency = false, variant }) => {
  return (
    <AppFeatureLink href={href} openInNewTab={openInNewTab}>
      <span className={cn(itemClassName[variant], isEmergency && emergencyClassName[variant])}>
        <Icon aria-hidden="true" className="size-5" />
        {text}
      </span>
    </AppFeatureLink>
  );
};
