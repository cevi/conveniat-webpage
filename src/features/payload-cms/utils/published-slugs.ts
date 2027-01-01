import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';

/** The fields {@link publishedSlugsByLocale} needs, for a read with `locale: 'all'`. */
export const PUBLISHED_SLUG_FIELDS = {
  seo: { urlSlug: true },
  _localized_status: true,
} as const;

/**
 * The URL slug of every published language version of a page. The `<head>` of a page and the
 * sitemap both take their language links from here, so that the two never disagree.
 *
 * A published locale without a slug is left out: its link would lead to the landing page, whose
 * slug is empty.
 *
 * @param page - the page, read with `locale: 'all'` and {@link PUBLISHED_SLUG_FIELDS}
 * @returns the URL slug by locale, for the locales this deployment serves
 */
export const publishedSlugsByLocale = (page: {
  seo?: unknown;
  _localized_status?: unknown;
}): Partial<Record<Locale, string>> => {
  // The generated types describe a read in one locale. Read in all of them, both fields are
  // keyed by locale, and a locale the page was never saved in has no entry.
  const { seo, _localized_status: status } = page as {
    seo?: { urlSlug?: Partial<Record<Locale, string | null>> | null } | null;
    _localized_status?: Partial<Record<Locale, { published?: boolean } | null>> | null;
  };

  const slugs: Partial<Record<Locale, string>> = {};
  for (const locale of i18nConfig.locales as Locale[]) {
    const slug = seo?.urlSlug?.[locale];
    if (status?.[locale]?.published === true && typeof slug === 'string') slugs[locale] = slug;
  }
  return slugs;
};
