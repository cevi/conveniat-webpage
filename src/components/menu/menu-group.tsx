import type { AppFeaturesVariant } from '@/components/menu/app-feature-menu-item';
import { Card } from '@/components/ui/card';
import { SectionLabel } from '@/components/ui/section-label';
import type React from 'react';

/**
 * A group of the app's features: a card of rows in the menu drawer, plain links in the desktop's
 * menu. Some entries ask in the browser whether to show themselves, so the group cannot know on
 * the server whether it has any; without a link or a button in it, it hides with its heading.
 */
export const MenuGroup: React.FC<{
  variant: AppFeaturesVariant;
  title: string | undefined;
  children: React.ReactNode;
}> = ({ variant, title, children }) => (
  <div className="not-has-[a,button]:hidden">
    {title !== undefined && (
      <SectionLabel className={variant === 'drawer' ? 'px-1 pb-1' : 'px-3 pb-1'}>
        {title}
      </SectionLabel>
    )}
    {variant === 'drawer' ? (
      <Card divided>{children}</Card>
    ) : (
      <div className="flex flex-col gap-0.5">{children}</div>
    )}
  </div>
);
