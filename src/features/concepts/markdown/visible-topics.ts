import type { ParsedConcept } from '@/features/concepts/markdown/parse-page';
import type { ConceptTopic } from '@/features/concepts/types';

/** The ids links in a text point to, like `#frage-warnstufen`. */
export const topicAnchor = (key: string): string => `thema-${key}`;
export const questionAnchor = (key: string): string => `frage-${key}`;

/**
 * The topics as they are drawn. The tasks for the readers stand in the list at the top, so a
 * topic that holds nothing else is left out.
 */
export const visibleTopics = ({ topics }: Pick<ParsedConcept, 'topics'>): ConceptTopic[] =>
  topics
    .map((topic) => ({ ...topic, blocks: topic.blocks.filter(({ type }) => type !== 'task') }))
    .filter(({ blocks }) => blocks.length > 0);
