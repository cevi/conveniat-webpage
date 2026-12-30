import { LinkComponent } from '@/components/ui/link-component';
import type {
  CampMapAnnotation,
  CampScheduleEntry,
  Document,
  GenericPage,
  Image as PayloadImage,
} from '@/features/payload-cms/payload-types';
import { slugToUrlMapping } from '@/features/payload-cms/slug-to-url-mapping';
import { getLanguagePrefix } from '@/features/payload-cms/utils/get-language-prefix';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import type { Locale } from '@/types/types';
import type { SerializedParagraphNode } from '@payloadcms/richtext-lexical';
import type { JSXConverters } from '@payloadcms/richtext-lexical/react';

/**
 * The fields of a link node.
 */
export interface LinkFields {
  url: string | undefined;
  linkType: string;
  newTab?: boolean;
  /** only set for links with `linkType: 'phone'` */
  phoneNumber?: string;
  doc: {
    value: string | GenericPage | CampMapAnnotation | CampScheduleEntry | Document | PayloadImage;
    relationTo: string;
  };
  fragment?: string;
}

/**
 * Resolves an internal link to the correct URL.
 * By stitching together the collection slug and the URL slug,
 * e.g. for a generic page: /page-slug.
 *
 * @param fields
 * @returns the URL, or undefined when the target of the link is not there
 *
 */

const resolveInternalLink = (fields: LinkFields, currentLocale?: Locale): string | undefined => {
  const url = fields.url ?? '';
  let baseUrl: string | undefined;

  // an id was not resolved, and Payload populates a deleted target as null
  if (typeof fields.doc.value === 'string' || (fields.doc.value as unknown) === null) {
    return undefined;
  } else {
    const documentValue = fields.doc.value;

    if (fields.linkType === 'internal') {
      switch (fields.doc.relationTo) {
        case 'generic-page': {
          // We cast to any to access _locale because it might not be present on all types in the union
          // or the specific generated type might differ slightly.
          // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-explicit-any
          const locale = currentLocale ?? ((documentValue as any)._locale as Locale);
          let langPrefix = getLanguagePrefix(locale);
          langPrefix = langPrefix === '' ? '' : `${langPrefix}/`;

          const valueWithSeo = documentValue as GenericPage;
          const urlSlug = `${valueWithSeo.seo.urlSlug}`;
          const collectionName = fields.doc.relationTo as string;
          for (const mappingValue of Object.values(slugToUrlMapping)) {
            if (mappingValue.slug === collectionName) {
              // might be undefined if locale is undefined
              const urlPrefix = mappingValue.urlPrefix[locale] as string | undefined;
              baseUrl =
                urlPrefix === '' || urlPrefix === undefined
                  ? `/${langPrefix}${urlSlug}`
                  : `/${langPrefix}${urlPrefix}/${urlSlug}`;
              break;
            }
          }

          break;
        }
        case 'camp-map-annotations': {
          const campAnnotation = documentValue as CampMapAnnotation;
          baseUrl = `/app/map?locationId=${campAnnotation.id}`;
          break;
        }
        case 'images':
        case 'documents': {
          const media = documentValue as Document | PayloadImage;
          baseUrl = `${media.url ?? ''}`;
          break;
        }
        case 'camp-schedule-entry': {
          const entry = documentValue as CampScheduleEntry;
          baseUrl = `/app/schedule?id=${entry.id}`;
          break;
        }
        default: {
          console.warn(`Unhandled link relationTo: ${fields.doc.relationTo}`);
          if (typeof document !== 'undefined') {
            void import('posthog-js').then(({ default: posthog }) => {
              posthog.capture('rich_text_link_unhandled_relation', {
                relationTo: fields.doc.relationTo,
              });
            });
          }
        }
      }
    }
  }

  const finalUrl = baseUrl ?? `/${url}`;
  const fragment = fields.fragment?.trim();
  if (fragment && fragment !== '') {
    const cleanFragment = fragment.startsWith('#') ? fragment.slice(1) : fragment;
    if (cleanFragment !== '') {
      return `${finalUrl}#${encodeURIComponent(cleanFragment)}`;
    }
  }

  return finalUrl;
};

const createLinkConverter =
  (locale?: Locale): JSXConverters<SerializedParagraphNode>['link'] =>
  ({ node, nodesToJSX }) => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment,@typescript-eslint/no-unsafe-member-access
    const children = nodesToJSX({ nodes: node.children });

    try {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      const fields = node.fields as unknown as LinkFields;

      let url = fields.url ?? '';

      if (fields.linkType === 'phone') {
        const telHref = phoneNumberToTelHref(fields.phoneNumber ?? '');
        // a phone link without a dialable number is rendered as plain text
        if (telHref === '') return <>{children}</>;

        return (
          <LinkComponent href={telHref} className="font-extrabold text-red-600" hideExternalIcon>
            {children}
          </LinkComponent>
        );
      }

      if (fields.linkType === 'internal') {
        const internalUrl = resolveInternalLink(fields, locale);
        // a link without a target to open is rendered as plain text
        if (internalUrl === undefined) return <>{children}</>;
        url = internalUrl;
      }

      return (
        <LinkComponent
          href={url}
          className="font-extrabold text-red-600"
          openInNewTab={fields.newTab ?? false}
        >
          {children}
        </LinkComponent>
      );
    } catch (error) {
      console.error('Error converting link node:', error);
      if (typeof document !== 'undefined') {
        void import('posthog-js').then(({ default: posthog }) => {
          posthog.captureException(error);
        });
      }
      return <>{children}</>;
    }
  };

/**
 *
 * Converts a link node to JSX.
 * Resolves external and internal links to the correct URL.
 *
 * @param locale - The locale used for resolving internal links.
 *
 */
export const getLinkJSXConverter = (locale?: Locale): JSXConverters<SerializedParagraphNode> => {
  const linkConverter = createLinkConverter(locale);
  return {
    link: linkConverter,
    autolink: linkConverter, // this is used to resolve copy-pasted links
  };
};

export const LinkJSXConverter = getLinkJSXConverter();
