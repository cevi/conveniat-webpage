'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import type { CopyFeedback } from '@/features/concepts/hooks/use-section-link';
import { useSectionLink } from '@/features/concepts/hooks/use-section-link';
import { conceptText } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import { Check, Link, X } from 'lucide-react';
import type React from 'react';

const FEEDBACK_ICONS = { copied: Check, failed: X } as const;

/**
 * The link to a section. With a mouse it shows in the margin left of the title as soon as that is
 * pointed at; on a touch screen it always stands at the right edge, pale.
 */
const SectionLink: React.FC<{
  anchor: string;
  title: string;
  feedback: CopyFeedback | undefined;
  onCopy: () => void;
}> = ({ anchor, title, feedback, onCopy }) => {
  const { locale } = useConcept().page;
  const Icon = feedback === undefined ? Link : FEEDBACK_ICONS[feedback];
  return (
    <a
      href={`#${anchor}`}
      aria-label={conceptText('copySectionLink', locale, { title })}
      title={conceptText('copyLink', locale)}
      className={cn(
        'absolute top-[calc(var(--title-line)/2-22px)] right-[-8px] grid h-[44px] w-[44px] place-items-center rounded-[7px] text-[#7f9389]',
        'lg:pointer-fine:top-[calc(var(--title-line)/2-14px)] lg:pointer-fine:right-full lg:pointer-fine:left-[var(--section-link-left,-36px)] lg:pointer-fine:h-[28px] lg:pointer-fine:w-auto lg:pointer-fine:justify-items-start lg:pointer-fine:text-[#23704a]',
        'lg:pointer-fine:opacity-0 lg:pointer-fine:group-hover/heading:opacity-100 lg:pointer-fine:focus-visible:opacity-100',
        feedback === 'copied' && 'text-[#23704a]',
        feedback === 'failed' && 'text-danger-text lg:pointer-fine:text-danger-text',
        feedback !== undefined && 'lg:pointer-fine:opacity-100',
      )}
      onClick={(event) => {
        // with a key held down it opens in a new tab, like any link
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onCopy();
      }}
    >
      <span className="grid h-[28px] w-[28px] place-items-center rounded-[7px] lg:pointer-fine:bg-[#e9f0ec]">
        <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
      </span>
    </a>
  );
};

/** The title of a section with the link to it, which is gone while it is edited and in the history. */
export const SectionHeading: React.FC<{
  as: 'h2' | 'h3' | 'h4';
  /** the id the link leads to */
  anchor: string;
  title: string;
  className: string;
  /** whether the title itself has the id, where no section around it does */
  isTarget?: boolean;
  wrapperClassName?: string;
  children: React.ReactNode;
}> = ({ as: Heading, anchor, title, className, isTarget = false, wrapperClassName, children }) => {
  const { page, editor, past } = useConcept();
  // a link leads to the page of today and never to an old state
  const hasLink = !editor.isOn && past === undefined;
  const { feedback, copy } = useSectionLink(anchor);
  const message =
    feedback === undefined
      ? undefined
      : conceptText(feedback === 'copied' ? 'linkCopied' : 'linkNotCopied', page.locale);
  return (
    <div
      {...(isTarget ? { id: anchor } : {})}
      className={cn(
        'group/heading relative scroll-mt-[12px]',
        Heading === 'h2' ? '[--title-line:28px] sm:[--title-line:30px]' : '[--title-line:22px]',
        hasLink && 'pr-[36px] lg:pointer-fine:pr-0',
        wrapperClassName,
      )}
    >
      <Heading className={className}>
        {children}
        {message !== undefined && (
          // behind the last word without moving it, on a touch screen above the link
          <span
            aria-hidden="true"
            className={cn(
              'absolute right-0 bottom-full rounded-[6px] bg-[#e9f0ec] px-[8px] text-[13.5px] leading-(--title-line) font-semibold whitespace-nowrap text-[#23704a] select-none',
              'lg:pointer-fine:right-auto lg:pointer-fine:bottom-auto lg:pointer-fine:bg-transparent',
              feedback === 'failed' && 'text-danger-text',
            )}
          >
            {message}
          </span>
        )}
      </Heading>
      {hasLink && (
        // the words in here are not a part of the concept somebody could comment on
        <span data-label className="select-none">
          <SectionLink
            anchor={anchor}
            title={title}
            feedback={feedback}
            onCopy={() => void copy()}
          />
          <span role="status" className="sr-only">
            {message}
          </span>
        </span>
      )}
    </div>
  );
};
