import { flowCells } from '@/features/concepts/markdown/flow';
import { inlineToText } from '@/features/concepts/markdown/inline-text';
import type { ParsedConcept } from '@/features/concepts/markdown/parse-page';
import { visibleTopics } from '@/features/concepts/markdown/visible-topics';
import type { ConceptBlock, ConceptPicture } from '@/features/concepts/types';

/** The list of tasks at the top of the page, next to the topics a place a comment is about. */
export const TASKS_PLACE = '#aufgaben';

const captionOf = ({ caption }: ConceptPicture): string => caption;

/** What a block says, without its formatting. */
export const blockText = (block: ConceptBlock): string => {
  switch (block.type) {
    case 'paragraph':
    case 'heading': {
      return inlineToText(block.children);
    }
    case 'list': {
      return block.items.map((item) => blocksText(item)).join(' ');
    }
    case 'table': {
      return [block.header, ...block.rows]
        .flatMap((row) => row.map(({ children }) => inlineToText(children)))
        .join(' ');
    }
    case 'quote':
    case 'appTeam': {
      return blocksText(block.children);
    }
    case 'code': {
      return block.value;
    }
    case 'pictures': {
      return block.pictures.map((picture) => captionOf(picture)).join(' ');
    }
    case 'steps': {
      return [
        blocksText(block.intro),
        captionOf(block.picture),
        ...block.steps.map(({ children }) => blocksText(children)),
      ].join(' ');
    }
    case 'flow': {
      return flowCells(block.steps)
        .map(({ children }) => inlineToText(children))
        .join(' ');
    }
    case 'question': {
      return `${block.title} ${blocksText(block.children)}`;
    }
    case 'task': {
      return `${inlineToText(block.title)} ${blocksText(block.children)}`;
    }
    case 'divider': {
      return '';
    }
  }
};

const blocksText = (blocks: readonly ConceptBlock[]): string =>
  blocks.map((block) => blockText(block)).join(' ');

/**
 * The text of a topic or of the tasks in the order the page shows it, to look for a passage in it.
 * Undefined when the page does not show the place.
 */
export const placeText = (
  parsed: Pick<ParsedConcept, 'topics' | 'tasks'>,
  place: string,
): string | undefined => {
  if (place === TASKS_PLACE) {
    const tasks = parsed.tasks.filter(({ archived }) => !archived);
    return tasks.length === 0 ? undefined : blocksText(tasks);
  }
  const topic = visibleTopics(parsed).find(({ key }) => key === place);
  return topic === undefined ? undefined : `${topic.title} ${blocksText(topic.blocks)}`;
};
