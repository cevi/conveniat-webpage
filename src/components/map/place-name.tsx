import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** The name of the place a small map is about, readable on any ground. */
export const PlaceName: React.FC<{
  color: string;
  className?: string;
  style?: React.CSSProperties;
  children: string;
}> = ({ color, className, style, children }) => (
  <span
    className={cn(
      'line-clamp-2 w-max max-w-[96px] text-[13px] leading-tight font-semibold hyphens-auto [hyphenate-limit-chars:10_4_4]',
      className,
    )}
    style={{ color, textShadow: '0 0 2px #fff, 0 0 2px #fff, 0 0 3px #fff', ...style }}
  >
    {children}
  </span>
);
