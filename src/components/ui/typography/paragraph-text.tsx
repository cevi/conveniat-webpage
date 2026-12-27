import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

export const ParagraphText: React.FC<{
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}> = ({ children, className, style }) => {
  return (
    <p
      className={cn(
        'font-body mb-2 max-w-2xl text-left text-base font-normal break-words text-gray-500',
        className,
      )}
      style={style}
    >
      {children}
    </p>
  );
};
