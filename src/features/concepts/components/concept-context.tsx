'use client';

import type { Drafts } from '@/features/concepts/hooks/use-drafts';
import type { TextEditor } from '@/features/concepts/hooks/use-text-editor';
import type {
  ConceptFeedback,
  ConceptPicture,
  ConceptQuestionFeedback,
  ConceptTask,
  ConceptTopic,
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
  tasks: (ConceptTask & { topicKey: string })[];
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
  /** the draft of a full admin, which takes no feedback */
  isPreview: boolean;
  locale: Locale;
  viewer: PageViewer;
  feedback: ConceptFeedback;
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
