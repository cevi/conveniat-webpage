import type { ConceptInline } from '@/features/concepts/types';

/** Running text without its formatting, for a label, a file name or an alternative text. */
export const inlineToText = (nodes: readonly ConceptInline[]): string =>
  nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
        case 'code': {
          return node.value;
        }
        case 'break': {
          return ' ';
        }
        default: {
          return inlineToText(node.children);
        }
      }
    })
    .join('');
