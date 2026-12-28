/*
The look of a concept page, from the approved mockup. Its boxes have a colour per meaning: blue asks
the readers something, brown is a task or a comment on a picture, green is "geklärt". Sizes are px,
because the root font grows on a desktop.
*/

/** The frame of a box in the text, by what is in it. */
export const boxClassNames = {
  question: 'border-[#c5d5ee] bg-[#eef3fb]',
  task: 'border-[#ecd5ae] bg-[#fdf5e8]',
  closed: 'border-[#c3dfcf] bg-[#edf6f0]',
  appTeam: 'border-line bg-[#f4f6f5]',
} as const;

export const boxClassName =
  'rounded-[12px] border px-[16px] py-[14px] max-sm:p-[13px] [&>:last-child]:mb-0';

/** The colour of a label or a link, by the same meanings. */
export const labelClassNames = {
  question: 'text-[#003d8f]',
  task: 'text-[#8a4b00]',
  closed: 'text-[#23704a]',
  appTeam: 'text-heading',
} as const;

export const labelClassName = 'text-[13.5px] leading-[1.3] font-bold';

export const boxTitleClassName =
  'text-heading font-body mt-[1px] mb-[6px] text-[17px] leading-[1.3] font-bold';

export const topicTitleClassName =
  'text-heading font-body mb-[10px] text-[22px] leading-[1.25] font-bold text-balance';

/** What is said next to something, like who ticked a task. */
export const mutedClassName = 'text-[13.5px] text-[#53655b]';

/** An action written as a word, as wide as a thumb on a phone. */
export const textButtonClassName =
  'inline-flex min-h-[44px] items-center text-[14px] font-semibold underline underline-offset-2 disabled:opacity-50 sm:min-h-[30px]';

/** The number of a comment on a picture. */
export const pinClassName =
  'grid h-[26px] w-[26px] shrink-0 place-items-center rounded-[50%_50%_50%_4px] text-[13px] font-bold text-white';
export const pinColorClassNames = { open: 'bg-[#8a4b00]', closed: 'bg-[#23704a]' } as const;
