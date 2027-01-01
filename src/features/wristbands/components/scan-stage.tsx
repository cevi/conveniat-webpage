import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const circleTones = {
  scan: 'bg-tint text-conveniat-green ring-[14px] ring-green-50 [&_svg]:size-12',
  off: 'bg-danger-soft text-danger ring-danger-soft/50 ring-[14px] [&_svg]:size-12',
  done: 'bg-conveniat-green text-white [&_svg]:size-14',
};

/** The round sign in the middle of the band sheet that says where the scanner stands. */
export const Circle: React.FC<{
  tone: keyof typeof circleTones;
  pulse?: boolean;
  children: React.ReactNode;
}> = ({ tone, pulse = false, children }) => (
  <div
    className={cn(
      'mx-auto my-6 grid size-28 place-items-center rounded-full',
      circleTones[tone],
      pulse && 'animate-pulse',
    )}
    aria-hidden
  >
    {children}
  </div>
);

/**
 * What the sign means and what to do. It keeps room for three lines, a long title or a long hint,
 * so the sheet stays as high as it is while the scanner goes from one state to the next.
 */
export const StageText: React.FC<{ title: string; hint: string; tone?: 'off' }> = ({
  title,
  hint,
  tone,
}) => (
  <div className="min-h-21">
    <p
      className={cn(
        'font-heading text-[22px] leading-tight font-extrabold text-balance',
        tone === 'off' ? 'text-danger-text' : 'text-heading',
      )}
    >
      {title}
    </p>
    <p className="mt-1 text-[15px] leading-normal text-balance text-green-700">{hint}</p>
  </div>
);
