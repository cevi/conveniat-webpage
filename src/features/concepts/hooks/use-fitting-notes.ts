'use client';

import { NOTE_GAP, placeNotes } from '@/features/concepts/utils/place-notes';
import type React from 'react';
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

interface Space {
  /** how far down the notes may go */
  sheet: number;
  /** how much higher the open notes are than closed ones */
  opened: number;
}

/** The label above the notes and the button below them. */
const LABEL_HEIGHT = 28;
const MORE_HEIGHT = 44;
/** Free at the end of a topic, so its last note does not touch the first one of the next. */
const END = 10;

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

/** A note of the topic, and how to find the line on the sheet it is about. */
export interface PlacedNote {
  name: string;
  findLine: (sheet: Element) => DOMRect | undefined;
}

/** The order of the notes and the free space above each, by their name. */
type Places = Record<string, { order: number; space: number }>;

/**
 * How much ground is free beside the topics below, down to the next notes. It is counted from the
 * end of the own row, so it stays the same when the notes make that row higher.
 */
const freeBelow = (column: HTMLElement, rowEnd: number): number => {
  const columns = [...document.querySelectorAll<HTMLElement>('[data-notes]')];
  const after = columns.slice(columns.indexOf(column) + 1);
  const next = after.find(({ offsetHeight }) => offsetHeight > 0);
  const end =
    next?.querySelector('aside')?.getBoundingClientRect().top ??
    after.at(-1)?.parentElement?.getBoundingClientRect().bottom ??
    rowEnd;
  return Math.max(0, end - rowEnd);
};

/**
 * Measures the room for the notes of a topic, which must not make it higher than its text, and
 * where each of them stands beside its line. A topic only looks at the notes below it, never at
 * those above, so the topics do not push each other back and forth.
 */
export const useFittingNotes = (
  notes: readonly PlacedNote[],
  lineHeight: number,
  openNote: string | undefined,
): {
  column: React.RefObject<HTMLDivElement | null>;
  list: React.RefObject<HTMLDivElement | null>;
  fitting: number | undefined;
  places: Places;
} => {
  const column = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** where the line of a note was last seen, for as long as its words are in an open field */
  const lines = useRef(new Map<string, number>());
  const [space, setSpace] = useState<Space>({ sheet: Number.POSITIVE_INFINITY, opened: 0 });
  const [places, setPlaces] = useState<Places>({});

  const measure = useEffectEvent(() => {
    const sheet = column.current?.parentElement?.previousElementSibling;
    if (!column.current?.parentElement || !sheet || list.current === null) return;
    const { top, bottom } = sheet.getBoundingClientRect();
    // on a phone the notes are below the text and not beside it
    if (column.current.parentElement.getBoundingClientRect().top >= bottom) return;
    // its text, as the sheet itself is as high as notes that need more room
    const textEnd = sheet.lastElementChild?.getBoundingClientRect().bottom ?? top;
    // the notes may go on beside the next topics, down to where the notes of those begin
    const padding = Number.parseFloat(getComputedStyle(sheet).paddingBottom) || 0;
    const end = Math.round(textEnd + padding + freeBelow(column.current, bottom) - top - END);

    const boxes = [...list.current.children].flatMap((element) => {
      const { offsetHeight: height, dataset } = element as HTMLElement;
      const note = notes.find(({ name }) => name === dataset['name']);
      if (note === undefined) return [];
      const line = note.findLine(sheet);
      if (line !== undefined && line.height > 0) {
        lines.current.set(note.name, line.top + line.height / 2 - top);
      }
      const middle = lines.current.get(note.name) ?? 0;
      return height === 0
        ? []
        : [{ name: note.name, height, wanted: middle - (lineHeight - NOTE_GAP) / 2 }];
    });
    const hasMore = boxes.length < notes.length;
    const tops = placeNotes(boxes, {
      start: LABEL_HEIGHT,
      end: end - (hasMore ? MORE_HEIGHT : 0),
      openNote,
    });
    let last = LABEL_HEIGHT;
    const next: Places = {};
    for (const [name, noteTop] of tops) {
      next[name] = { order: Object.keys(next).length, space: Math.round(noteTop - last) };
      last = noteTop + (boxes.find((box) => box.name === name)?.height ?? 0) + NOTE_GAP;
    }
    setPlaces((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));

    // the one that is open and the one somebody is writing
    const opened = [
      ...list.current.querySelectorAll('[data-note][aria-expanded="true"], [data-new-note]'),
    ].reduce(
      (sum, note) => sum + (note.parentElement?.offsetHeight ?? 0) + NOTE_GAP - lineHeight,
      0,
    );
    setSpace((current) =>
      current.sheet === end && current.opened === opened ? current : { sheet: end, opened },
    );
  });

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => measure());
    const sheet = column.current?.parentElement?.previousElementSibling;
    if (sheet !== null && sheet !== undefined) observer.observe(sheet);
    if (list.current !== null) observer.observe(list.current);
    // with the space above them, as the notes of the topics below decide how far down these may go
    for (const notesOfTopic of document.querySelectorAll('[data-notes]')) {
      observer.observe(notesOfTopic, { box: 'border-box' });
    }
    return (): void => observer.disconnect();
  }, []);
  // any render can move a line or change a note; the state only changes when one really did
  useLayoutEffect(() => measure());
  return { column, list, fitting: countFittingNotes(notes.length, lineHeight, space), places };
};
