'use client';

import type { Drafts } from '@/features/concepts/hooks/use-drafts';
import type {
  ConceptFeedback,
  ConceptPicture,
  ConceptQuestionFeedback,
  ConceptTask,
  ConceptTopic,
} from '@/features/concepts/types';
import type { Locale } from '@/types/types';
import { createContext, use } from 'react';

/** What the page tells the browser about who looks at it; the ids stay on the server. */
export type PageViewer =
  { kind: 'user'; isFullAdmin: boolean } | { kind: 'guest'; seesOthers: boolean };

/** A page as the server hands it to the browser, with its text already parsed. */
export interface ConceptPageData {
  slug: string;
  title: string;
  publishedAt: string | undefined;
  /** the draft of a full admin, which takes no feedback */
  isPreview: boolean;
  locale: Locale;
  viewer: PageViewer;
  topics: ConceptTopic[];
  tasks: ConceptTask[];
  /** the pictures the text shows, each with the topic it is commented under */
  pictures: (ConceptPicture & { topicKey: string })[];
  dimensions: Record<string, { width: number; height: number }>;
  /** the number of every question, by its key */
  numbers: Record<string, number>;
  feedback: ConceptFeedback;
}

export interface ConceptContextValue {
  page: ConceptPageData;
  feedback: ConceptFeedback;
  drafts: Drafts;
  /** the picture shown large per topic, by the keys of both */
  shownPictures: Readonly<Record<string, string>>;
  showPicture: (topicKey: string, pictureKey: string) => void;
  /** the comment whose spot somebody asked to see */
  highlightedPin: string | undefined;
  showPin: (pin: { id: string; picture: string }) => void;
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
