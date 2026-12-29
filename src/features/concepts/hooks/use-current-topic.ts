'use client';

import { topicAnchor, topicAnchorOf } from '@/features/concepts/markdown/anchors';
import type { ConceptTopic } from '@/features/concepts/types';
import type React from 'react';
import { useEffect, useRef, useSyncExternalStore } from 'react';

/** A topic is the current one from here on, a little below where a link to it stops. */
const READING_LINE = 150;

const topOf = (key: string): number =>
  document.querySelector(`#${CSS.escape(topicAnchor(key))}`)?.getBoundingClientRect().top ??
  Number.POSITIVE_INFINITY;

const readCurrentTopic = (topics: readonly ConceptTopic[]): string | undefined => {
  const { scrollY, innerHeight, location } = globalThis as unknown as Window;
  const isAtEnd = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  if (isAtEnd) {
    // the last topics are too short to reach the line, so the one a link led to counts
    const anchor = location.hash.slice(1);
    const linked = topics.find(({ key }) => topicAnchor(key) === (topicAnchorOf(anchor) ?? anchor));
    const top = linked === undefined ? -1 : topOf(linked.key);
    return top >= 0 && top < innerHeight ? linked?.key : topics.at(-1)?.key;
  }
  return topics.findLast(({ key }) => topOf(key) <= READING_LINE)?.key;
};

const EVENTS = ['scroll', 'resize', 'hashchange'] as const;

const subscribe = (onChange: () => void): (() => void) => {
  for (const event of EVENTS) globalThis.addEventListener(event, onChange, { passive: true });
  return (): void => {
    for (const event of EVENTS) globalThis.removeEventListener(event, onChange);
  };
};

/** The key of the topic somebody is reading, or undefined above the first one. */
export const useCurrentTopic = (topics: readonly ConceptTopic[]): string | undefined =>
  useSyncExternalStore(
    subscribe,
    () => readCurrentTopic(topics),
    (): undefined => {},
  );

/** Keeps the current entry in sight in a list that is higher than the window. */
export const useCurrentInSight = (
  current: string | undefined,
): React.RefObject<HTMLElement | null> => {
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    const entry = list.current?.querySelector('[aria-current]');
    if (list.current === null || entry === null || entry === undefined) return;
    const { top, bottom } = list.current.getBoundingClientRect();
    const place = entry.getBoundingClientRect();
    // only the list itself moves, never the page
    if (place.top < top) list.current.scrollTop -= top - place.top;
    else if (place.bottom > bottom) list.current.scrollTop += place.bottom - bottom;
  }, [current]);
  return list;
};
