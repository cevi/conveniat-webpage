import { cn } from '@/utils/tailwindcss-override';

/*
 * The alert management is the one page of the admin panel with the look of shadcn/ui, on Payload's
 * colours, so that the dark theme follows. Sizes are in pixels: the admin's root font is 13px.
 */

const FOCUS_CLASSES =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--theme-elevation-800)';

const BUTTON_CLASSES = cn(
  'inline-flex h-[38px] shrink-0 cursor-pointer items-center justify-center gap-[7px] rounded-[8px] border border-solid px-[13px] text-[14px] font-semibold whitespace-nowrap disabled:cursor-default @max-[960px]:h-[44px]',
  FOCUS_CLASSES,
);

export const outlineButtonClasses = cn(
  BUTTON_CLASSES,
  'border-(--theme-elevation-150) bg-(--theme-elevation-0) text-(--theme-elevation-800) hover:bg-(--theme-elevation-50)',
);

export const primaryButtonClasses = cn(
  BUTTON_CLASSES,
  'border-transparent bg-(--theme-elevation-800) text-(--theme-elevation-0) hover:bg-(--theme-elevation-700) disabled:bg-(--theme-elevation-150) disabled:text-(--theme-elevation-600)',
);

export const iconButtonClasses = cn(
  'flex size-[38px] shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-(--theme-elevation-800) hover:bg-(--theme-elevation-100) disabled:cursor-default disabled:text-(--theme-elevation-400) @max-[960px]:size-[44px]',
  FOCUS_CLASSES,
);
