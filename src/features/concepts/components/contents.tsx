'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { useConcept } from '@/features/concepts/components/concept-context';
import { useCurrentInSight, useCurrentTopic } from '@/features/concepts/hooks/use-current-topic';
import { topicAnchor } from '@/features/concepts/markdown/anchors';
import type { ContentsEntry } from '@/features/concepts/markdown/contents';
import { contentsOf } from '@/features/concepts/markdown/contents';
import { conceptText } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronDown, List } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

/** The two looks of the list, beside the sheet of the concept and in the sheet from below. */
const listClassNames = {
  rail: {
    list: 'border-l-[2px] border-[#cbd6cf]',
    link: 'ml-[-2px] block border-l-[2px] border-transparent py-[6px] pr-[6px] pl-[14px] text-[14px] leading-[1.35] text-[#53655b] hover:text-[#22322a]',
    child: 'pl-[28px] text-[13.5px]',
    current: 'border-[#23704a] font-bold text-[#22322a]',
  },
  sheet: {
    list: '',
    link: 'flex min-h-[44px] items-center rounded-[10px] px-[12px] py-[8px] text-[15px] leading-[1.35] text-[#22322a]',
    child: 'pl-[32px] text-[#53655b]',
    current: 'bg-[#e3efe8] font-bold text-[#22322a]',
  },
} as const;

/** The chapters, and below the one that is being read the topics that belong to it. */
const ContentsList: React.FC<{
  entries: ContentsEntry[];
  current: string | undefined;
  look: keyof typeof listClassNames;
  onChoose?: () => void;
}> = ({ entries, current, look, onChoose }) => {
  const classNames = listClassNames[look];
  const link = (
    { key, title }: { key: string; title: string },
    isChild: boolean,
  ): React.ReactNode => (
    <a
      href={`#${topicAnchor(key)}`}
      aria-current={key === current ? 'location' : undefined}
      className={cn(
        classNames.link,
        isChild && classNames.child,
        key === current && classNames.current,
      )}
      onClick={onChoose}
    >
      {title}
    </a>
  );
  return (
    <ul className={classNames.list}>
      {entries.map((entry) => {
        const isOpen = [entry, ...entry.children].some(({ key }) => key === current);
        return (
          <li key={entry.key}>
            {link(entry, false)}
            {isOpen && entry.children.length > 0 && (
              <ul>
                {entry.children.map((child) => (
                  <li key={child.key}>{link(child, true)}</li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
};

/** On a narrow screen: a bar that names the topic being read and opens the list. */
const ContentsBar: React.FC<{ entries: ContentsEntry[]; current: string | undefined }> = ({
  entries,
  current,
}) => {
  const { topics, locale } = useConcept().page;
  const [isOpen, setIsOpen] = useState(false);
  const label = conceptText('contents', locale);
  const title = topics.find(({ key }) => key === current)?.title;
  return (
    <nav
      aria-label={label}
      className="sticky top-0 z-20 border-b border-[#d5dcd8] bg-white xl:hidden"
    >
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="text-heading flex h-[47px] w-full items-center gap-[10px] px-[16px] text-left text-[15px] font-semibold sm:px-[42px]"
        onClick={() => setIsOpen(true)}
      >
        <List aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
        {title !== undefined && <span className="sr-only">{label}: </span>}
        <span className="min-w-0 flex-1 truncate">{title ?? label}</span>
        <ChevronDown aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
      </button>
      <BottomSheet open={isOpen} onOpenChange={setIsOpen} title={label}>
        <ContentsList
          entries={entries}
          current={current}
          look="sheet"
          onChoose={() => setIsOpen(false)}
        />
      </BottomSheet>
    </nav>
  );
};

/** On a wide screen: the list left of the concept, in sight wherever somebody reads. */
const ContentsRail: React.FC<{ entries: ContentsEntry[]; current: string | undefined }> = ({
  entries,
  current,
}) => {
  const { page, past } = useConcept();
  const { locale } = page;
  const list = useCurrentInSight(current);
  const label = conceptText('contents', locale);
  return (
    <div className="hidden pl-[20px] xl:block">
      <nav
        ref={list}
        aria-label={label}
        className={cn(
          'sticky top-[24px] max-h-[calc(100vh-48px)] overflow-y-auto',
          // the timeline of the history takes the foot of the window
          past !== undefined && 'max-h-[calc(100vh-194px)]',
        )}
      >
        <p className="text-heading mb-[8px] text-[13.5px] font-bold">{label}</p>
        <ContentsList entries={entries} current={current} look="rail" />
      </nav>
    </div>
  );
};

/** The page with its table of contents, which is built from the titles of its topics. */
export const WithContents: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { topics } = useConcept().page;
  const current = useCurrentTopic(topics);
  const entries = contentsOf(topics);
  return (
    <>
      <ContentsBar entries={entries} current={current} />
      <div className="mx-auto max-w-[1240px] sm:py-[24px] xl:grid xl:max-w-[1460px] xl:grid-cols-[220px_minmax(0,1fr)]">
        <ContentsRail entries={entries} current={current} />
        {children}
      </div>
    </>
  );
};
