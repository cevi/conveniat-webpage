'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import type { DraftPassage } from '@/features/concepts/utils/draft-store';
import { PASSAGE_DRAFT } from '@/features/concepts/utils/draft-store';
import { partOf, passageOf, rangesOf } from '@/features/concepts/utils/page-text';
import type React from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

/** The names of the two marks, which `passages.tsx` gives their colours. */
export const PASSAGE_MARK = 'concept-passage';
export const OPEN_PASSAGE_MARK = 'concept-passage-open';

const lengthOf = ({ ranges }: { ranges: Range[] }): number => ranges.join('').length;
const contains = (range: Range, { clientX, clientY }: MouseEvent): boolean =>
  [...range.getClientRects()].some(
    ({ left, right, top, bottom }) =>
      clientX >= left && clientX <= right && clientY >= top && clientY <= bottom,
  );

/**
 * Marks the passages that have a comment and opens it on a click; one on a part of a flow without a
 * comment marks that part. The browser paints the marks
 * over the text, so the text itself is not taken apart; an old browser shows it without them.
 */
export const usePassageMarks = (): void => {
  const { page, feedback, drafts, editor, openNote, showNote } = useConcept();
  const { topics, tasks, isReadOnly } = page;
  const { passages } = feedback;
  const draft =
    drafts.texts[PASSAGE_DRAFT] === undefined || isReadOnly ? undefined : drafts.passage;
  const marked = useRef<{ id: string; ranges: Range[] }[]>([]);

  useEffect(() => {
    marked.current = passages
      // a settled comment steps back until somebody opens it
      .filter(
        ({ id, closed, isChanged }) => !isChanged && (closed === undefined || id === openNote),
      )
      .map((passage) => ({ id: passage.id, ranges: rangesOf(passage.place, passage) }));
    if (!('highlights' in CSS)) return;
    const isOpen = ({ id }: { id: string }): boolean => id === openNote;
    const open = new Highlight(
      ...marked.current.filter((mark) => isOpen(mark)).flatMap(({ ranges }) => ranges),
      ...(draft === undefined ? [] : rangesOf(draft.place, draft)),
    );
    open.priority = 1;
    CSS.highlights.set(OPEN_PASSAGE_MARK, open);
    CSS.highlights.set(
      PASSAGE_MARK,
      new Highlight(
        ...marked.current.filter((mark) => !isOpen(mark)).flatMap(({ ranges }) => ranges),
      ),
    );
    return (): void => {
      CSS.highlights.delete(PASSAGE_MARK);
      CSS.highlights.delete(OPEN_PASSAGE_MARK);
    };
    // the topics and tasks are what the ranges point into
  }, [topics, tasks, feedback.tasks, passages, draft, openNote, editor.isOn]);

  const openAt = useEffectEvent((event: MouseEvent): void => {
    if (editor.isOn || document.getSelection()?.isCollapsed === false) return;
    if (event.target instanceof Element && event.target.closest('a, button, input') !== null) {
      return;
    }
    const hits = marked.current.filter(({ ranges }) =>
      ranges.some((range) => contains(range, event)),
    );
    // where two overlap, the shorter one lies on top
    const hit = hits.toSorted((one, other) => lengthOf(one) - lengthOf(other))[0];
    if (hit !== undefined) {
      showNote(hit.id);
      return;
    }
    // marked like by hand, so the button to comment appears below it
    const part =
      isReadOnly || !(event.target instanceof Element) ? undefined : partOf(event.target);
    if (part === undefined) return;
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(part);
  });
  useEffect(() => {
    const onClick = (event: MouseEvent): void => openAt(event);
    document.addEventListener('click', onClick);
    return (): void => document.removeEventListener('click', onClick);
  }, []);
};

export interface MarkedPassage {
  passage: DraftPassage;
  /** below the end of the marked text, from the corner of the page */
  left: number;
  top: number;
}

/**
 * The passage somebody has marked. While `isPressed` it stays, because a phone drops the selection
 * as soon as the finger touches the button.
 */
export const useMarkedPassage = (
  isPressed: React.RefObject<boolean>,
): { marked: MarkedPassage | undefined; clear: () => void } => {
  const [marked, setMarked] = useState<MarkedPassage>();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = (): void => {
      if (isPressed.current) return;
      const selection = document.getSelection();
      const range =
        selection === null || selection.isCollapsed || selection.rangeCount === 0
          ? undefined
          : selection.getRangeAt(0);
      const passage = range === undefined ? undefined : passageOf(range);
      const last = range === undefined ? undefined : [...range.getClientRects()].at(-1);
      setMarked(
        passage === undefined || last === undefined
          ? undefined
          : { passage, left: last.right + window.scrollX, top: last.bottom + window.scrollY },
      );
    };
    // the handles of the selection are still being moved
    const onChange = (): void => {
      clearTimeout(timer);
      timer = setTimeout(read, 150);
    };
    document.addEventListener('selectionchange', onChange);
    return (): void => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', onChange);
    };
  }, [isPressed]);
  return { marked, clear: () => setMarked(undefined) };
};
