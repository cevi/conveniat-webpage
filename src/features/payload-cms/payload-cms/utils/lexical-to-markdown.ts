import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';

export interface LexicalNode {
  type: string;
  text?: string;
  format?: number;
  children?: LexicalNode[];
}

export interface LexicalRichText {
  root?: LexicalNode;
}

/** Finds the address of a link that does not carry one itself, like a link to a page of the CMS. */
export type LinkUrlResolver = (node: LexicalNode) => string | undefined;

/** The address a link stores itself: the number of a phone link, the URL of any other. */
const ownLinkUrl = (node: LexicalNode): string => {
  const { fields = {}, url } = node as LexicalNode & {
    fields?: { linkType?: string; phoneNumber?: string | null; url?: string | null };
    url?: string;
  };
  if (fields.linkType === 'phone') return phoneNumberToTelHref(fields.phoneNumber ?? '');
  return fields.url ?? url ?? '';
};

/** The nodes that stand on their own lines, separated by a blank line. */
const BLOCK_TYPES = new Set(['paragraph', 'list', 'heading', 'quote']);

/**
 * Serializes a lexical rich text tree into the lightweight markdown dialect the
 * chat renders (see `format-message-content.tsx`).
 *
 * Both ways of breaking a line in the editor have to survive this conversion, and
 * stay apart: a new paragraph (enter) leaves a blank line, as it does in the editor,
 * a soft break (shift+enter, and every newline of a pasted text block) only starts
 * a new line. The chat cannot tell the two apart once both are a newline.
 *
 * @param node the tree
 * @param resolveLinkUrl asked first for the address of every link; without an answer the link
 *   keeps its own address, and one that has none becomes its text
 */
export const serializeLexicalToMarkdown = (
  node: LexicalNode | null | undefined,
  resolveLinkUrl?: LinkUrlResolver,
): string => {
  const serialize = (child: LexicalNode): string =>
    serializeLexicalToMarkdown(child, resolveLinkUrl);
  if (node === undefined || node === null) return '';
  if (node.type === 'text') {
    let text = node.text ?? '';
    if (node.format !== undefined && (node.format & 1) !== 0) text = `*${text}*`; // Bold
    if (node.format !== undefined && (node.format & 2) !== 0) text = `_${text}_`; // Italic
    return text;
  }
  // A soft line break carries no children and no text, so it has to be handled
  // before the generic branches below, which would silently drop it.
  if (node.type === 'linebreak') return '\n';
  if (node.type === 'link' || node.type === 'autolink') {
    const url = resolveLinkUrl?.(node) ?? ownLinkUrl(node);
    const childrenText = node.children
      ? node.children.map((child) => serialize(child)).join('')
      : '';
    if (url !== '') {
      if (childrenText === url) return childrenText;
      return `[${childrenText}](${url})`;
    }
    return childrenText;
  }
  if (node.children !== undefined) {
    const children = node.children;
    if (node.type === 'list') {
      return children.map((child) => serialize(child)).join('\n');
    }
    if (node.type === 'listitem') {
      // a nested list starts on the line after its item
      const itemText = children
        .map((child) => {
          const childText = serialize(child);
          return child.type === 'list' ? `\n${childText}` : childText;
        })
        .join('');
      return `- ${itemText}`;
    }
    if (children.some((child) => BLOCK_TYPES.has(child.type))) {
      // An empty paragraph adds no second gap: editors used it for the one the
      // chat did not show between paragraphs.
      return children
        .map((child) => serialize(child))
        .filter((block) => block.trim() !== '')
        .join('\n\n');
    }
    return children.map((child) => serialize(child)).join('');
  }
  return '';
};

export const getLexicalText = (richText: unknown, resolveLinkUrl?: LinkUrlResolver): string => {
  if (richText === undefined || richText === null || richText === '') return '';
  if (typeof richText === 'string') return richText;
  const lexicalRichText = richText as LexicalRichText;
  if (lexicalRichText.root !== undefined) {
    return serializeLexicalToMarkdown(lexicalRichText.root, resolveLinkUrl).trim();
  }
  return JSON.stringify(richText);
};
