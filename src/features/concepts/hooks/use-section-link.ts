'use client';

import { commentNumberOf, topicAnchorOf } from '@/features/concepts/markdown/anchors';
import type { ConceptFeedback } from '@/features/concepts/types';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

export type CopyFeedback = 'copied' | 'failed';

/** How long the confirmation stays up. */
const FEEDBACK_MS = 2000;

/** Copies the link to a section or a comment of the page and puts it in the address bar, without scrolling. */
export const useSectionLink = (
  anchor: string,
): { feedback: CopyFeedback | undefined; copy: () => Promise<void> } => {
  const [feedback, setFeedback] = useState<CopyFeedback>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => (): void => clearTimeout(timer.current), []);

  const copy = async (): Promise<void> => {
    const { origin, pathname } = globalThis.location;
    globalThis.history.replaceState(globalThis.history.state, '', `#${anchor}`);
    clearTimeout(timer.current);
    try {
      // without the search part, which asks for the preview only a full admin sees
      await navigator.clipboard.writeText(`${origin}${pathname}#${anchor}`);
      setFeedback('copied');
    } catch {
      setFeedback('failed');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFeedback(undefined), FEEDBACK_MS);
  };
  return { feedback, copy };
};

/** Opens the topic of a subheading that no longer has the words an old link names it by. */
export const useRenamedSections = (): void => {
  useEffect(() => {
    const goToTopic = (): void => {
      const anchor = globalThis.location.hash.slice(1);
      const topic = topicAnchorOf(anchor);
      if (topic === undefined || document.querySelector(`#${CSS.escape(anchor)}`) !== null) return;
      document.querySelector(`#${CSS.escape(topic)}`)?.scrollIntoView();
    };
    goToTopic();
    globalThis.addEventListener('hashchange', goToTopic);
    return (): void => globalThis.removeEventListener('hashchange', goToTopic);
  }, []);
};

/** Opens the comment the address leads to, and goes to it. */
export const useLinkedComment = (
  { pins, passages }: Pick<ConceptFeedback, 'pins' | 'passages'>,
  showNote: (name: string) => void,
): void => {
  const goToComment = useEffectEvent((): void => {
    const linked = commentNumberOf(globalThis.location.hash.slice(1));
    const comment = [...pins, ...passages].find(({ number }) => number === linked);
    if (comment !== undefined) showNote(comment.id);
  });
  useEffect(() => {
    const onHashChange = (): void => goToComment();
    // the browser says it cannot flush from inside of an effect
    const frame = requestAnimationFrame(onHashChange);
    globalThis.addEventListener('hashchange', onHashChange);
    return (): void => {
      cancelAnimationFrame(frame);
      globalThis.removeEventListener('hashchange', onHashChange);
    };
  }, []);
};
