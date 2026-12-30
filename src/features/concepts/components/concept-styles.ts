/*
The look of a concept page, from the approved mockup. Its boxes have a colour per meaning: blue asks
the readers something, brown is a task, green is "geklärt". Sizes are px, because the root font
grows on a desktop. Every colour is a pastel with darker text of the same tone, so the page stays
quiet; only the one primary button is a full colour.

Pink is what the readers wrote, answers, comments and ticks, and it is used for nothing else. So
nobody takes the opinion of a reader for a part of the concept, or the other way round. The same on a
picture: a blue square is a step the page explains, a pink bubble a comment, and in the text a
passage with a pink ground has one. What is settled is hollow and nearly grey.

A source, the document something comes from, is a grey mark, with an arrow when it has a link: blue would make it a step or
an ordinary link, pink the word of a reader.
`render-concept-pdf.ts` draws the same, and `CONCEPT_FORMAT` tells the authors.
*/

/** The frame of a box in the text, by what is in it. */
export const boxClassNames = {
  question: 'border-[#c5d5ee] bg-[#eef3fb]',
  task: 'border-[#ecd5ae] bg-[#fdf5e8]',
  closed: 'border-[#c3dfcf] bg-[#edf6f0]',
  appTeam: 'border-line bg-[#f4f6f5]',
} as const;

/** The link to a section in a box stands outside of it, where those of the topics are. */
export const boxClassName =
  '[--section-link-left:-53px] rounded-[12px] border px-[16px] py-[14px] max-sm:p-[13px] [&>:last-child]:mb-0';

/** The colour of a label or a link, by the same meanings. */
export const labelClassNames = {
  question: 'text-[#35598f]',
  task: 'text-[#7d5622]',
  closed: 'text-[#33694e]',
  appTeam: 'text-heading',
  reader: 'text-[#7d1f55]',
} as const;

export const labelClassName = 'text-[13.5px] leading-[1.3] font-bold';

export const boxTitleClassName =
  'text-heading font-body mt-[1px] mb-[6px] text-[17px] leading-[1.3] font-bold';

export const topicTitleClassName =
  'text-heading font-body mb-[14px] text-[22px] leading-[1.25] font-bold text-balance sm:text-[24px]';

/** A button of the toolbar, which is only its icon where there is no room for the word. */
export const toolbarButtonClassName =
  'text-heading h-[44px] min-w-[44px] gap-[8px] rounded-[14px] px-[14px] font-semibold max-lg:px-0 [&_svg]:size-[18px]';

/** What is said next to something, like who ticked a task. */
export const mutedClassName = 'text-[13.5px] text-[#53655b]';

/** An action written as a word, as wide as a thumb on a phone. */
export const textButtonClassName =
  'inline-flex min-h-[44px] items-center text-[14px] font-semibold underline underline-offset-2 disabled:opacity-50 sm:min-h-[30px]';

/**
 * The frame of what readers wrote. A settled one is hollow and in a pink that is nearly grey, like
 * its number. Its colours are paler instead of see-through, so its text keeps a contrast of 4.5:1.
 */
export const readerCardClassNames = {
  open: 'border-[#efc9dc] bg-[#fdf3f8]',
  closed: 'border-[#ddd5d9] bg-white/50 text-[#6b5a63]',
} as const;

/** A word about the readers in the middle of the concept, like how many answered. */
export const readerChipClassName =
  'inline-flex items-center gap-[6px] rounded-full border border-[#efc9dc] bg-[#fdf3f8] px-[10px] py-[3px] text-[13.5px] leading-[1.35] text-[#7d1f55]';

/** A source in the text. One box that breaks its lines inside, as in a narrow cell of a table. */
export const referenceClassName =
  'bg-quiet text-heading inline-flex max-w-full items-start gap-[4px] rounded-[6px] border border-[#cfd9d3] px-[6px] py-[1px] align-baseline text-[0.93em] leading-[1.4] font-semibold';

/** What the history shows as put into the text or taken out of it. */
export const changeClassNames = {
  added: 'bg-[#dcefe3] text-[#1f4a35] no-underline',
  removed: 'bg-[#f6e3dc] text-[#7a3b25] line-through',
} as const;

/** The number of a step, in the picture and in the list below it. */
export const stepNumberClassName =
  'grid h-[22px] w-[22px] place-items-center rounded-[5px] border border-[#5f8bd0] bg-[#dce8fa] text-[13px] leading-none font-bold text-[#28477a]';

/** The number of a comment on a picture, a bubble whose tip is at the bottom left. */
export const pinClassName =
  'grid h-[26px] min-w-[26px] shrink-0 place-items-center rounded-[13px_13px_13px_2px] border-[1.5px] border-[#cf6fa3] px-[3px] text-[13px] leading-none font-bold';
/**
 * A settled comment is hollow and nearly grey. Its line has a contrast of 3:1 on white, so it is
 * still found on a light picture.
 */
export const pinColorClassNames = {
  open: 'bg-[#f9dcea] text-[#7d1f55]',
  closed: 'border-[#a08c96] bg-white text-[#6b5a63]',
} as const;
