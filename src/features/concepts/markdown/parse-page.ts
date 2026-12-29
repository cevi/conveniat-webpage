import { isConceptKey, parseTopic } from '@/features/concepts/markdown/parse-topic';
import type { ConceptProblem } from '@/features/concepts/markdown/problems';
import { conceptProblems } from '@/features/concepts/markdown/problems';
import type {
  ConceptBlock,
  ConceptPicture,
  ConceptQuestion,
  ConceptTask,
  ConceptTopic,
} from '@/features/concepts/types';

/** A topic as Payload stores it. A draft may lack any part of it. */
export interface StoredTopic {
  key?: string | null;
  markdown?: string | null;
  archived?: boolean | null;
}

interface InTopic {
  topicKey: string;
  topicTitle: string;
}

export interface ParsedConcept {
  /** the topics the page shows, without anything archived */
  topics: ConceptTopic[];
  /** every question the text holds, the archived ones and those of archived topics included */
  questions: (ConceptQuestion & InTopic)[];
  tasks: (ConceptTask & InTopic)[];
  /** the pictures the page shows, each once, with the first caption it has */
  pictures: (ConceptPicture & InTopic)[];
  problems: ConceptProblem[];
}

/** The pictures a block shows itself, without those of the blocks inside it. */
const picturesOf = (block: ConceptBlock): ConceptPicture[] => {
  if (block.type === 'pictures') return block.pictures;
  return block.type === 'steps' ? [block.picture] : [];
};

/** All blocks of a topic with the ones inside them. */
const walk = (blocks: readonly ConceptBlock[]): ConceptBlock[] =>
  blocks.flatMap((block): ConceptBlock[] => {
    switch (block.type) {
      case 'list': {
        return [block, ...block.items.flatMap((item) => walk(item))];
      }
      case 'steps': {
        return [block, ...walk(block.intro), ...block.steps.flatMap((step) => walk(step.children))];
      }
      case 'quote':
      case 'question':
      case 'task':
      case 'appTeam': {
        return [block, ...walk(block.children)];
      }
      default: {
        return [block];
      }
    }
  });

/** The names of all pictures in some blocks, the ones inside other blocks included. */
export const pictureKeysIn = (blocks: readonly ConceptBlock[]): string[] =>
  walk(blocks).flatMap((block) => picturesOf(block).map(({ key }) => key));

const isArchived = (block: ConceptBlock): boolean =>
  (block.type === 'question' || block.type === 'task') && block.archived;

/**
 * Reads the text of a whole page: what it shows, and what in it carries a key. The same reading is
 * behind the page, the PDF, the MCP tools and the check before publishing.
 */
export const parseConcept = (stored: readonly StoredTopic[] | null | undefined): ParsedConcept => {
  const result: ParsedConcept = {
    topics: [],
    questions: [],
    tasks: [],
    pictures: [],
    problems: [],
  };
  const topicKeys = new Set<string>();
  const taken = { frage: new Set<string>(), aufgabe: new Set<string>() };
  const pictureKeys = new Set<string>();

  /** Whether a key is new; two blocks with one key would share their answers. */
  const claim = (block: keyof typeof taken, key: string): boolean => {
    if (taken[block].has(key)) {
      result.problems.push(conceptProblems.duplicateKey(block, key));
      return false;
    }
    taken[block].add(key);
    return true;
  };

  for (const [index, entry] of (stored ?? []).entries()) {
    const markdown = entry.markdown ?? '';
    const storedKey = entry.key ?? '';
    // a draft without a key is still shown, under a key nothing else can have
    const key = storedKey === '' ? `thema-${index + 1}` : storedKey;
    if (!isConceptKey(storedKey)) result.problems.push(conceptProblems.badTopicKey(storedKey));
    if (topicKeys.has(key)) {
      result.problems.push(conceptProblems.duplicateTopic(key));
      continue;
    }
    topicKeys.add(key);

    const { topic, problems } = parseTopic(key, markdown);
    result.problems.push(...problems);
    const place = { topicKey: key, topicTitle: topic.title };
    const isTopicArchived = entry.archived === true;

    const blocks = topic.blocks.filter((block) => {
      if (block.type === 'question') {
        if (!claim('frage', block.key)) return false;
        result.questions.push({
          ...block,
          ...place,
          archived: block.archived || isTopicArchived,
        });
      }
      if (block.type === 'task') {
        if (!claim('aufgabe', block.key)) return false;
        result.tasks.push({ ...block, ...place, archived: block.archived || isTopicArchived });
      }
      return !isArchived(block);
    });
    if (isTopicArchived) continue;

    for (const block of walk(blocks)) {
      for (const picture of picturesOf(block)) {
        if (pictureKeys.has(picture.key)) continue;
        pictureKeys.add(picture.key);
        result.pictures.push({ ...picture, ...place });
      }
    }
    result.topics.push({ ...topic, blocks });
  }
  return result;
};

/**
 * The number of every question: one it already has stays, a new one takes the number its text
 * fixes, or else the next free one in the order of the page. Numbers are never handed out twice,
 * so `numbered` has to hold the questions that are gone from the text as well.
 */
export const numberQuestions = (
  questions: readonly Pick<ConceptQuestion, 'key' | 'fixedNumber'>[],
  numbered: ReadonlyMap<string, number>,
): { numbers: Map<string, number>; problems: ConceptProblem[] } => {
  const numbers = new Map(numbered);
  const used = new Set(numbered.values());
  const problems: ConceptProblem[] = [];
  const open = questions.filter(({ key }) => !numbers.has(key));

  for (const { key, fixedNumber } of open) {
    if (fixedNumber === undefined) continue;
    if (used.has(fixedNumber)) {
      problems.push(conceptProblems.numberTaken(key, fixedNumber));
      continue;
    }
    numbers.set(key, fixedNumber);
    used.add(fixedNumber);
  }
  let next = Math.max(0, ...used) + 1;
  for (const { key } of open) {
    if (numbers.has(key)) continue;
    numbers.set(key, next);
    next += 1;
  }
  return { numbers, problems };
};
