import { environmentVariables } from '@/config/environment-variables';
import type { LinkFieldDataType } from '@/features/payload-cms/payload-cms/shared-fields/link-field';
import type {
  LexicalNode,
  LexicalRichText,
  LinkUrlResolver,
} from '@/features/payload-cms/payload-cms/utils/lexical-to-markdown';
import { getURLForLinkField } from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import type { Locale } from '@/types/types';
import type { Payload } from 'payload';

type LinkReference = NonNullable<LinkFieldDataType['reference']>;

interface InternalLink {
  relationTo: LinkReference['relationTo'];
  id: string;
  fragment: string | undefined;
}

/** What a link names in the CMS, whether Payload populated it or not; undefined for a URL. */
const internalLinkOf = (node: LexicalNode): InternalLink | undefined => {
  if (node.type !== 'link') return undefined;
  const { fields } = node as LexicalNode & {
    fields?: {
      linkType?: string;
      doc?: { relationTo: LinkReference['relationTo']; value: string | { id: string } } | null;
      fragment?: string | null;
    };
  };
  if (fields?.linkType !== 'internal' || fields.doc === undefined || fields.doc === null) {
    return undefined;
  }
  const { relationTo, value } = fields.doc;
  const id = typeof value === 'string' ? value : value.id;
  return { relationTo, id, fragment: fields.fragment ?? undefined };
};

const collectInternalLinks = (node: LexicalNode): InternalLink[] => {
  const link = internalLinkOf(node);
  return [
    ...(link === undefined ? [] : [link]),
    ...(node.children ?? []).flatMap((child) => collectInternalLinks(child)),
  ];
};

/**
 * Loads what the internal links of a rich text point to, for text that leaves the CMS: such a
 * link stores the id of a document, and only the document knows its address.
 *
 * @returns the full address of each internal link; undefined for every other link, and for one
 *   whose document was deleted
 */
export const loadInternalLinkUrls = async (
  payload: Payload,
  richText: unknown,
  locale: Locale,
): Promise<LinkUrlResolver> => {
  const root = (richText as LexicalRichText | null | undefined)?.root;
  const links = root === undefined ? [] : collectInternalLinks(root);

  const documents = new Map<string, unknown>();
  await Promise.all(
    [...new Set(links.map(({ relationTo }) => relationTo))].map(async (collection) => {
      const ids = links.filter(({ relationTo }) => relationTo === collection).map(({ id }) => id);
      const { docs } = await payload.find({
        collection,
        where: { id: { in: ids } },
        locale,
        fallbackLocale: 'de',
        depth: 0,
        pagination: false,
      });
      for (const document_ of docs) documents.set(`${collection}/${document_.id}`, document_);
    }),
  );

  return (node) => {
    const link = internalLinkOf(node);
    if (link === undefined) return;
    const value = documents.get(`${link.relationTo}/${link.id}`);
    if (value === undefined) return;
    const path = getURLForLinkField(
      {
        type: 'reference',
        reference: { relationTo: link.relationTo, value } as LinkReference,
        fragment: link.fragment ?? null,
      },
      locale,
    );
    if (path === undefined) return;
    // a bracket, as in the name of a file, would end the markdown link early
    return new URL(path, environmentVariables.APP_HOST_URL)
      .toString()
      .replaceAll('(', '%28')
      .replaceAll(')', '%29');
  };
};
