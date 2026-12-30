import { getLinkTargetURLCached } from '@/features/payload-cms/api/cached-link-target';
import type { LinkFieldDataType } from '@/features/payload-cms/payload-cms/shared-fields/link-field';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical';

const logger = createLogger('pages:render');

/** An internal link as it is stored: it names its target by id. */
interface UnresolvedLinkNode {
  fields: {
    linkType: string;
    url?: string;
    fragment?: string | null;
    doc?: { relationTo: NonNullable<LinkFieldDataType['reference']>['relationTo']; value: string };
  };
}

const isUnresolvedLinkNode = (node: object): node is UnresolvedLinkNode => {
  const { type, fields } = node as {
    type?: unknown;
    fields?: { linkType?: unknown; doc?: { value?: unknown } | null } | null;
  };
  return (
    (type === 'link' || type === 'autolink') &&
    fields?.linkType === 'internal' &&
    typeof fields.doc?.value === 'string'
  );
};

const findUnresolvedLinks = (content: unknown): UnresolvedLinkNode[] => {
  if (typeof content !== 'object' || content === null) return [];
  if (isUnresolvedLinkNode(content)) return [content];
  return Object.values(content).flatMap((value) => findUnresolvedLinks(value));
};

/**
 * Gives every internal link in `content` the address of its target, in place. Payload populates
 * the links of a page's own texts, but not those further down, like the ones in a form a page
 * shows, which reach the renderer as a bare id.
 *
 * @param content a rich text, or anything that holds some, like the sections of a form
 * @param locale the language the content is shown in
 */
export async function resolveRichTextLinks(content: unknown, locale: Locale): Promise<void> {
  await Promise.all(
    findUnresolvedLinks(content).map(async ({ fields }) => {
      const { doc, fragment } = fields;
      if (doc === undefined) return;

      try {
        const url = await getLinkTargetURLCached(doc.relationTo, doc.value, locale);
        // without an address the link stays as it is, and the renderer shows its text alone
        if (url === undefined) return;

        const anchor = fragment?.trim().replace(/^#/, '') ?? '';
        fields.linkType = 'custom';
        fields.url = anchor === '' ? url : `${url}#${encodeURIComponent(anchor)}`;
        delete fields.doc;
      } catch (error) {
        logger.warn('Failed to resolve a rich text link', {
          error,
          'payload.link_relation_to': doc.relationTo,
          'payload.link_document_id': doc.value,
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
