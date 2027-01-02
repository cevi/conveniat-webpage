import { LinkComponent } from '@/components/ui/link-component';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

export const CallToAction: React.FC<{
  children?: React.ReactNode;
  href: string | undefined;
  inverted?: boolean;
  useMargin?: boolean;
}> = ({ children, href, inverted = false, useMargin = true }) => {
  if (href === undefined) return;

  return (
    <div className={cn('flex h-fit min-h-full justify-end', useMargin && 'mt-4 mb-6')}>
      <LinkComponent
        href={href}
        hideExternalIcon
        className={cn(
          'font-heading cursor-pointer rounded-[8px] px-8 py-3 text-center text-lg leading-normal font-bold duration-100',
          inverted
            ? 'site:focus-visible:ring-4 site:focus-visible:ring-conveniat-green border-red-700 bg-none text-red-700 outline-2 hover:border-red-800 hover:text-red-800'
            : 'bg-red-700 text-red-100 hover:bg-red-800',
        )}
      >
        {children}
      </LinkComponent>
    </div>
  );
};
