import { environmentVariables } from '@/config/environment-variables';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import { dailyText, openingHoursText, weekdayText } from '@/features/map/utils/opening-hours-texts';
import { escapeHTML } from '@/features/payload-cms/payload-cms/utils/html-utils';
import { getImageAltInLocale } from '@/features/payload-cms/payload-cms/utils/images-meta-fields';
import { loadInternalLinkUrls } from '@/features/payload-cms/payload-cms/utils/internal-link-urls';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import type { Locale, StaticTranslationString } from '@/types/types';
import {
  convertLexicalToHTML,
  defaultHTMLConverters,
  type HTMLConverter,
} from '@payloadcms/richtext-lexical/html';
import type { SerializedLexicalNode } from '@payloadcms/richtext-lexical/lexical';
import type { Payload } from 'payload';

const openInAppText: StaticTranslationString = {
  de: 'In der conveniat27-App öffnen',
  fr: "Ouvrir dans l'app conveniat27",
  en: 'Open in the conveniat27 app',
};

interface LinkNode extends SerializedLexicalNode {
  fields?: { linkType?: string; phoneNumber?: string; url?: string };
  children?: SerializedLexicalNode[];
}

const LINK_PROTOCOLS: ReadonlySet<string> = new Set(['https:', 'http:', 'mailto:', 'tel:']);

/**
 * A full address, because the text is shown on another website. Undefined for one that is none, or
 * that would run something there.
 */
const toFullUrl = (url: string): string | undefined => {
  const full = URL.parse(url, environmentVariables.APP_HOST_URL);
  if (full === null || url === '') return undefined;
  return LINK_PROTOCOLS.has(full.protocol) ? full.href : undefined;
};

const toHtml = async (
  payload: Payload,
  description: NonNullable<CampMapAnnotationPoint['description']>,
  locale: Locale,
): Promise<string> => {
  const internalUrlOf = await loadInternalLinkUrls(payload, description, locale);
  const link: Exclude<HTMLConverter<LinkNode>, string> = ({
    node,
    nodesToHTML,
    converters,
    parent,
  }) => {
    const { linkType, phoneNumber = '', url = '' } = node.fields ?? {};
    const text = nodesToHTML({
      converters,
      nodes: node.children ?? [],
      parent: { ...node, parent },
    }).join('');
    let href: string | undefined;
    if (linkType === 'phone') href = phoneNumberToTelHref(phoneNumber);
    else if (linkType === 'internal') href = internalUrlOf(node);
    else href = toFullUrl(url);
    // a link without an address stays as its words
    return href === undefined || href === '' ? text : `<a href="${escapeHTML(href)}">${text}</a>`;
  };
  return convertLexicalToHTML({
    converters: { ...defaultHTMLConverters, link, autolink: link },
    data: description,
    disableContainer: true,
  });
};

/**
 * What the app tells everybody about a place, as HTML for another map: its description, its opening
 * hours, its pictures and a link to it. Chats, posts and shifts at the place are no part of it.
 */
export const describePlace = async (
  payload: Payload,
  place: CampMapAnnotationPoint | CampMapAnnotationPolygon,
  locale: Locale,
): Promise<string> => {
  const { id, openingHours, images } = place;
  // absent on a place that was saved without one
  const description = place.description as CampMapAnnotationPoint['description'] | null | undefined;
  const hours = (openingHours ?? []).map(({ day, time }) => {
    const dayText = day === null || day === undefined ? dailyText : weekdayText[day];
    return `<li>${dayText[locale]}: ${escapeHTML(time)}</li>`;
  });
  const pictures = images.flatMap((image) => {
    const url = toFullUrl(image.sizes?.tiny?.url ?? image.url ?? '');
    if (url === undefined) return [];
    const alt = escapeHTML(getImageAltInLocale(locale, image));
    const fullUrl = toFullUrl(image.url ?? '') ?? url;
    return `<a href="${escapeHTML(fullUrl)}"><img src="${escapeHTML(url)}" alt="${alt}"></a>`;
  });
  const appUrl = toFullUrl(`/app/map?locationId=${id}`) ?? '';
  return [
    description !== undefined && description !== null
      ? await toHtml(payload, description, locale)
      : '',
    hours.length > 0 ? `<p>${openingHoursText[locale]}</p><ul>${hours.join('')}</ul>` : '',
    ...pictures,
    `<p><a href="${escapeHTML(appUrl)}">${openInAppText[locale]}</a></p>`,
  ].join('');
};
