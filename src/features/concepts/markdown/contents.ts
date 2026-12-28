import type { ConceptTopic } from '@/features/concepts/types';

type ContentsTopic = Pick<ConceptTopic, 'key' | 'title'>;

/** A line of the table of contents, with the topics that belong to it. */
export interface ContentsEntry extends ContentsTopic {
  children: ContentsTopic[];
}

const CHAPTER_NUMBER = /^\d+\./;

/**
 * The table of contents of a page. A topic with a number, like "3. Mängel melden", is a chapter,
 * and the topics without one that follow it belong to it. A page without numbers is a flat list.
 */
export const contentsOf = (topics: readonly ContentsTopic[]): ContentsEntry[] => {
  const entries: ContentsEntry[] = [];
  let chapter: ContentsEntry | undefined;
  for (const { key, title } of topics) {
    const isChapter = CHAPTER_NUMBER.test(title);
    if (!isChapter && chapter !== undefined) {
      chapter.children.push({ key, title });
      continue;
    }
    const entry: ContentsEntry = { key, title, children: [] };
    if (isChapter) chapter = entry;
    entries.push(entry);
  }
  return entries;
};
