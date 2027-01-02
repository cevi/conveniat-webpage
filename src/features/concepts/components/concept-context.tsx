'use client';

import type { Drafts } from '@/features/concepts/hooks/use-drafts';
import type { TextEditor } from '@/features/concepts/hooks/use-text-editor';
import type {
  ConceptChange,
  ConceptFeedback,
  ConceptHistoryStop,
  ConceptPicture,
  ConceptQuestionFeedback,
  ConceptTask,
  ConceptTopic,
  ConceptVariant,
  PictureDimensions,
} from '@/features/concepts/types';
import type { Locale } from '@/types/types';
import { createContext, use } from 'react';

/** What the page tells the browser about who looks at it; the ids stay on the server. */
export type PageViewer =
  { kind: 'user'; isFullAdmin: boolean } | { kind: 'guest'; seesOthers: boolean };

/** The text of a page, already parsed, with what belongs to it. */
export interface ConceptText {
  title: string;
  publishedAt: string | undefined;
  topics: ConceptTopic[];
  tasks: (ConceptTask & { topicKey: string; change?: ConceptChange })[];
  /** the pictures the text shows, each with the topic it is commented under */
  pictures: (ConceptPicture & { topicKey: string })[];
  dimensions: Record<string, PictureDimensions>;
  /** the number of every question, by its key */
  numbers: Record<string, number>;
  /** the Markdown of every topic by its key, for whoever may change it; empty for others */
  markdowns: Record<string, string>;
}

/** A page as the server hands it to the browser. */
export interface ConceptPageData extends ConceptText {
  slug: string;
  /** the variants to switch between, this page among them; empty when it has no other */
  variants: ConceptVariant[];
  /** the draft of a full admin or an old state, which take no feedback */
  isReadOnly: boolean;
  locale: Locale;
  viewer: PageViewer;
  feedback: ConceptFeedback;
}

/** A page as it was at a time. */
export interface PastConcept {
  text: ConceptText;
  feedback: ConceptFeedback;
  /** what the viewer can bring back to it, which is everything that differs from the page of today */
  restorable: { page: boolean; topics: string[] };
  /** the changes shown in it that can be taken back on their own */
  undoable: string[];
}

/** Something of the history that is asked about before it is done. */
export type HistoryAction =
  { kind: 'page' } | { kind: 'topic'; topic: string } | { kind: 'undo'; id: string; topic: string };

/** The point of the history a page is shown at. */
export interface ShownPast extends Pick<PastConcept, 'restorable' | 'undoable'> {
  stop: ConceptHistoryStop;
  /** whether it is the last point, and with it the page of today */
  isLatest: boolean;
  ask: (action: HistoryAction) => void;
}

export interface ConceptContextValue {
  page: ConceptPageData;
  feedback: ConceptFeedback;
  drafts: Drafts;
  editor: TextEditor;
  /** the one note that is open, by the names of `note.tsx`; its spot stands out in the picture */
  openNote: string | undefined;
  setOpenNote: (name: string | undefined) => void;
  /** opens a note and goes to it */
  showNote: (name: string) => void;
  /** the picture that is open large, by its key */
  shownPicture: string | undefined;
  openPicture: (key: string) => void;
  closePicture: () => void;
  /** shows the history of the page, at the last change of a topic when one is named */
  openHistory: (topicKey?: string) => void;
  /** undefined for the page of today */
  past?: ShownPast | undefined;
}

const ConceptContext = createContext<ConceptContextValue | undefined>(undefined);

export const ConceptProvider = ConceptContext.Provider;

export const useConcept = (): ConceptContextValue => {
  const value = use(ConceptContext);
  if (value === undefined) throw new Error('Rendered outside of a concept page');
  return value;
};

/** The answers to a question, or an open one for a question the server does not know yet. */
export const questionFeedback = (
  { page, feedback }: Pick<ConceptContextValue, 'page' | 'feedback'>,
  key: string,
): ConceptQuestionFeedback =>
  feedback.questions.find((question) => question.key === key) ?? {
    id: '',
    key,
    number: page.numbers[key] ?? 0,
    state: 'open',
    entries: [],
  };
