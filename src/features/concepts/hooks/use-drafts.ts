'use client';

import type { ConceptDrafts, DraftPassage, DraftSpot } from '@/features/concepts/utils/draft-store';
import {
  changeDrafts,
  NO_DRAFTS,
  PASSAGE_DRAFT,
  readDrafts,
  SPOT_DRAFT,
  subscribeToDrafts,
  withoutText,
  withText,
} from '@/features/concepts/utils/draft-store';
import { useMemo, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

/** The id of the field a draft is typed into. */
export const draftFieldId = (key: string): string => `entwurf-${key}`;

const focusField = (key: string): void =>
  document.querySelector<HTMLElement>(`#${CSS.escape(draftFieldId(key))}`)?.focus();

export interface Drafts extends ConceptDrafts {
  /** opens a field, with a text to start from unless something is typed in it already */
  open: (key: string, text?: string) => void;
  /** opens the field for a spot; a comment that is being typed moves there with its text */
  openSpot: (spot: DraftSpot) => void;
  /** the same for a passage of the text */
  openPassage: (passage: DraftPassage) => void;
  type: (key: string, text: string) => void;
  close: (key: string) => void;
}

export const useDrafts = (slug: string): Drafts => {
  const drafts = useSyncExternalStore(
    subscribeToDrafts,
    () => readDrafts(slug),
    () => NO_DRAFTS,
  );
  const actions = useMemo(
    (): Omit<Drafts, keyof ConceptDrafts> => ({
      open: (key, text = ''): void => {
        flushSync(() =>
          changeDrafts(slug, (current) => withText(current, key, current.texts[key] ?? text)),
        );
        focusField(key);
      },
      openSpot: (spot): void => {
        flushSync(() =>
          changeDrafts(slug, (current) => ({
            ...withText(current, SPOT_DRAFT, current.texts[SPOT_DRAFT] ?? ''),
            spot,
          })),
        );
        focusField(SPOT_DRAFT);
      },
      openPassage: (passage): void => {
        flushSync(() =>
          changeDrafts(slug, (current) => ({
            ...withText(current, PASSAGE_DRAFT, current.texts[PASSAGE_DRAFT] ?? ''),
            passage,
          })),
        );
        focusField(PASSAGE_DRAFT);
      },
      type: (key, text): void => changeDrafts(slug, (current) => withText(current, key, text)),
      close: (key): void => changeDrafts(slug, (current) => withoutText(current, key)),
    }),
    [slug],
  );
  return { ...drafts, ...actions };
};
