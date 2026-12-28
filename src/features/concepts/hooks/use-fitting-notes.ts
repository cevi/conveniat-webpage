'use client';

import type React from 'react';
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

interface Space {
  /** how high the sheet beside the notes is */
  sheet: number;
  /** how much higher the open notes are than closed ones */
  opened: number;
}

/** The label above the notes and the button below them. */
const LABEL_HEIGHT = 28;
const MORE_HEIGHT = 44;

/** How many notes fit beside the sheet, or undefined when not even the open one does. */
export const countFittingNotes = (
  count: number,
  lineHeight: number,
  { sheet, opened }: Space,
): number | undefined => {
  const free = sheet - LABEL_HEIGHT - opened;
  if (count * lineHeight <= free) return count;
  const fitting = Math.floor((free - MORE_HEIGHT) / lineHeight);
  return fitting >= 1 ? fitting : undefined;
};

/** Measures the room for the notes of a topic, which must not make it higher than its text. */
export const useFittingNotes = (
  count: number,
  lineHeight: number,
): {
  column: React.RefObject<HTMLDivElement | null>;
  list: React.RefObject<HTMLDivElement | null>;
  fitting: number | undefined;
} => {
  const column = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState<Space>({ sheet: Number.POSITIVE_INFINITY, opened: 0 });
  const measure = useEffectEvent(() => {
    const sheet = column.current?.parentElement?.previousElementSibling;
    // the one that is open and the one somebody is writing
    const open = list.current?.querySelectorAll(
      '[data-note][aria-expanded="true"], [data-new-note]',
    );
    const next = {
      // the padding of the column at both ends
      sheet: (sheet?.clientHeight ?? 0) - 36,
      opened: [...(open ?? [])].reduce(
        (sum, note) => sum + (note.parentElement?.offsetHeight ?? 0) + 6 - lineHeight,
        0,
      ),
    };
    setSpace((current) =>
      current.sheet === next.sheet && current.opened === next.opened ? current : next,
    );
  });
  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(() => measure());
    const sheet = column.current?.parentElement?.previousElementSibling;
    if (sheet !== null && sheet !== undefined) observer.observe(sheet);
    if (list.current !== null) observer.observe(list.current);
    return (): void => observer.disconnect();
  }, []);
  return { column, list, fitting: countFittingNotes(count, lineHeight, space) };
};
