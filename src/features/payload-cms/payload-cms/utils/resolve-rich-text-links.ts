import { getLinkTargetURLCached } from '@/features/payload-cms/api/cached-link-target';
import type { LinkFieldDataType } from '@/features/payload-cms/payload-cms/shared-fields/link-field';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical';

const logger = createLogger('pages:render');

/** A link to one of our own documents, which it names by id or carries as a copy. */
interface InternalLinkNode {
  fields: {
    linkType: string;
    url?: string;
    fragment?: string | null;
    doc?: {
      relationTo: NonNullable<LinkFieldDataType['reference']>['relationTo'];
      value: string | { id: string };
    };
  };
}

const isInternalLinkNode = (node: object): node is InternalLinkNode => {
  const { type, fields } = node as {
    type?: unknown;
    fields?: {
      linkType?: unknown;
      doc?: { value?: string | { id?: unknown } | null } | null;
    } | null;
  };
  const target = fields?.doc?.value;
  return (
    (type === 'link' || type === 'autolink') &&
    fields?.linkType === 'internal' &&
    typeof (typeof target === 'object' ? target?.id : target) === 'string'
  );
};

const findInternalLinks = (content: unknown): InternalLinkNode[] => {
  if (typeof content !== 'object' || content === null) return [];
  if (isInternalLinkNode(content)) return [content];
  return Object.values(content).flatMap((value) => findInternalLinks(value));
};

/**
 * Gives every internal link in `content` the address of its target, in place. Payload populates
 * the links of a page's own texts, but not those further down, like the ones in a form a page
 * shows, which reach the renderer as a bare id. A copy of the target, populated or stored with
 * the text, is dropped: it can hold fields the reader may not see.
 *
 * @param content a rich text, or anything that holds some, like the sections of a form
 * @param locale the language the content is shown in
 */
export async function resolveRichTextLinks(content: unknown, locale: Locale): Promise<void> {
  await Promise.all(
    findInternalLinks(content).map(async ({ fields }) => {
      const { doc, fragment } = fields;
      if (doc === undefined) return;
      const id = typeof doc.value === 'string' ? doc.value : doc.value.id;
      // without an address the link keeps the id alone, and the renderer shows only its text
      doc.value = id;

      try {
        const url = await getLinkTargetURLCached(doc.relationTo, id, locale);
        if (url === undefined) return;

        const anchor = fragment?.trim().replace(/^#/, '') ?? '';
        fields.linkType = 'custom';
        fields.url = anchor === '' ? url : `${url}#${encodeURIComponent(anchor)}`;
        delete fields.doc;
      } catch (error) {
        logger.warn('Failed to resolve a rich text link', {
          error,
          'payload.link_relation_to': doc.relationTo,
          'payload.link_document_id': id,
        });
      }
    }),
  );
}

/**
 * Utility to resolve links in an array of objects that have a description field.
 */
export async function resolveLinksInArray<T extends { description?: SerializedEditorState }>(
  items: T[],
  locale: Locale,
): Promise<T[]> {
  await Promise.all(items.map((item) => resolveRichTextLinks(item.description, locale)));
  return items;
}
