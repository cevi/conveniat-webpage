'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import { CONCEPT_LOCALE } from '@/features/concepts/constants';
import {
  OPEN_PASSAGE_MARK,
  PASSAGE_MARK,
  useMarkedPassage,
  usePassageMarks,
} from '@/features/concepts/hooks/use-passages';
import { conceptText } from '@/features/concepts/texts';
import { MessageSquarePlus } from 'lucide-react';
import type React from 'react';
import { useRef } from 'react';
import { createPortal } from 'react-dom';

/** The pink of the comments; the utilities of Tailwind do not reach a mark of the browser. */
const MARK_STYLES = `
::highlight(${PASSAGE_MARK}) { background-color: #f9dcea; }
::highlight(${OPEN_PASSAGE_MARK}) { background-color: #f0bdd6; }`;

const WIDTH = 150;
const EDGE = 8;

/** The button below the text somebody has marked. */
const CommentButton: React.FC = () => {
  const { page, drafts, setOpenNote } = useConcept();
  const isPressed = useRef(false);
  const { marked, clear } = useMarkedPassage(isPressed);
  if (marked === undefined) return;
  const { passage, left, top } = marked;
  return createPortal(
    <button
      type="button"
      // it hangs on the body, outside of what the page marks as German
      lang={CONCEPT_LOCALE}
      style={{
        top,
        left: `clamp(${EDGE}px, ${left - WIDTH / 2}px, 100vw - ${WIDTH + EDGE * 3}px)`,
        width: WIDTH,
      }}
      // on a phone below the handles of the selection
      className="absolute z-40 mt-[8px] flex h-[44px] items-center justify-center gap-[8px] rounded-[10px] border border-[#efc9dc] bg-white text-[14.5px] font-semibold text-[#7d1f55] shadow-lg hover:bg-[#fdf3f8] sm:h-[38px] pointer-coarse:mt-[30px]"
      onPointerDown={(event) => {
        isPressed.current = true;
        event.preventDefault();
      }}
      onPointerCancel={() => (isPressed.current = false)}
      onPointerLeave={() => (isPressed.current = false)}
      onClick={() => {
        isPressed.current = false;
        document.getSelection()?.removeAllRanges();
        clear();
        setOpenNote(undefined);
        drafts.openPassage(passage);
      }}
    >
      <MessageSquarePlus aria-hidden="true" className="h-[17px] w-[17px]" />
      {conceptText('comment', page.locale)}
    </button>,
    document.body,
  );
};

/** Comments on the text itself: the marks in it, and the button to write a new one. */
export const Passages: React.FC = () => {
  const { page, editor } = useConcept();
  usePassageMarks();
  return (
    <>
      <style>{MARK_STYLES}</style>
      {!page.isReadOnly && !editor.isOn && <CommentButton />}
    </>
  );
};
