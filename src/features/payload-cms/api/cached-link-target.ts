import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type { LinkFieldDataType } from '@/features/payload-cms/payload-cms/shared-fields/link-field';
import { getURLForLinkField } from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import { PUBLISHED_IN_LOCALE } from '@/features/payload-cms/payload-cms/utils/published-in-locale';
import type { Locale } from '@/types/types';
import { withSpan } from '@/utils/tracing-helpers';
import config from '@payload-config';
import { cacheLife, cacheTag } from 'next/cache';
import { getPayload } from 'payload';

type LinkReference = NonNullable<LinkFieldDataType['reference']>;

const readLinkTarget = async (
  relationTo: LinkReference['relationTo'],
  id: string,
  locale: Locale,
): Promise<object | undefined> => {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: relationTo,
    // a draft keeps its slug to itself
    where:
      relationTo === 'generic-page'
        ? { and: [{ id: { equals: id } }, PUBLISHED_IN_LOCALE] }
        : { id: { equals: id } },
    locale,
    fallbackLocale: false,
    depth: 0,
    limit: 1,
    pagination: false,
    // Payload builds the address of a file from its name
    select:
      relationTo === 'generic-page' ? { seo: { urlSlug: true } } : { url: true, filename: true },
  });
  return docs[0];
};

/**
 * The address of a document an editor linked to, or undefined when there is nothing to open: it
 * was deleted, or it is a page that is not published. A page that is not published in `locale`
 * opens in German.
 *
 * It returns the address and nothing else of the document, because the caller hands it to the
 * browser. Who may open the target is checked there, not here.
 */
export const getLinkTargetURLCached = async (
  relationTo: LinkReference['relationTo'],
  id: string,
  locale: Locale,
): Promise<string | undefined> => {
  'use cache';
  cacheLife('hours');
  cacheTag('payload', `doc:${relationTo}:${id}`);

  return await withSpan('getLinkTargetURLCached', async () => {
    const locales = relationTo === 'generic-page' ? new Set([locale, LOCALE.DE]) : [locale];
    let url: string | undefined;
    for (const targetLocale of locales) {
      const value = await readLinkTarget(relationTo, id, targetLocale);
      if (value === undefined) continue;
      const reference = { relationTo, value } as LinkReference;
      url = getURLForLinkField({ type: 'reference', reference }, targetLocale);
      break;
    }
    return url;
  });
};
