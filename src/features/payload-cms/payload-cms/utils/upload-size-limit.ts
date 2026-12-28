import type { Locale, StaticTranslationString } from '@/types/types';

const BYTES_PER_MB = 1024 * 1024;

/**
 * The largest file that may pass through Node, for every upload collection. Payload's default is
 * 20 MB.
 * The request around it also carries the document's fields, so `client_max_body_size` in
 * nginx/nginx.conf and `proxyClientMaxBodySize` in next.config.ts sit a little above it; raise all
 * three together.
 */
export const MAX_UPLOAD_FILE_BYTES = 100 * BYTES_PER_MB;
export const MAX_UPLOAD_REQUEST_BYTES = MAX_UPLOAD_FILE_BYTES + 5 * BYTES_PER_MB;

/** The largest document. It goes from the browser straight into the bucket, see `DocumentUploads`. */
export const MAX_DOCUMENT_FILE_BYTES = 1024 * BYTES_PER_MB;

const LIMIT_MB = MAX_UPLOAD_FILE_BYTES / BYTES_PER_MB;

/** Keeps a number on the line of its unit, and French guillemets on the line of their words. */
const NBSP = '\u00A0';

/** What the server answers when it stops reading an upload, without knowing the file's name. */
export const fileTooLargeMessage: StaticTranslationString = {
  de: `Die Datei ist zu gross. Erlaubt sind höchstens ${LIMIT_MB}${NBSP}MB pro Datei.`,
  en: `The file is too large. Files can be at most ${LIMIT_MB}${NBSP}MB.`,
  fr: `Le fichier est trop volumineux. La taille maximale est de ${LIMIT_MB}${NBSP}Mo par fichier.`,
};

const SWISS_NUMBER_LOCALES: Record<Locale, string> = { de: 'de-CH', en: 'en-CH', fr: 'fr-CH' };

/** `312.4 MB`, and from a gigabyte on `1.25 GB`. */
const formatBytes = (bytes: number, locale: Locale): string => {
  const isGigabytes = bytes >= 1024 * BYTES_PER_MB;
  const amount = new Intl.NumberFormat(SWISS_NUMBER_LOCALES[locale], {
    maximumFractionDigits: isGigabytes ? 2 : 1,
  }).format(bytes / BYTES_PER_MB / (isGigabytes ? 1024 : 1));
  const unit = isGigabytes ? 'G' : 'M';
  return `${amount}${NBSP}${unit}${locale === 'fr' ? 'o' : 'B'}`;
};

/**
 * How large a file an editor may pick. Node has to read an image to make its smaller versions,
 * and an SVG or XML file to check it for scripts, so those keep the limit of what passes through
 * the server. Everything else can only be meant for the documents.
 *
 * @param file - the MIME type of the picked file, as the browser names it
 * @returns the limit in bytes
 */
export const maxFileBytesFor = ({ type }: { type: string }): number =>
  /^image\/|[+/]xml$/.test(type) ? MAX_UPLOAD_FILE_BYTES : MAX_DOCUMENT_FILE_BYTES;

/**
 * Names the file and its size, for the admin panel, which refuses the file before sending it.
 *
 * @param file - the name, byte size and MIME type of the refused file
 * @param locale - the admin panel's language
 * @returns the message to show the editor
 */
export const fileTooLargeMessageFor = (
  { name, size, type }: { name: string; size: number; type: string },
  locale: Locale,
): string => {
  const actual = formatBytes(size, locale);
  const limit = formatBytes(maxFileBytesFor({ type }), locale);
  switch (locale) {
    case 'en': {
      return `“${name}” is ${actual}. Files can be at most ${limit}.`;
    }
    case 'fr': {
      return `«${NBSP}${name}${NBSP}» fait ${actual}. La taille maximale est de ${limit} par fichier.`;
    }
    default: {
      return `«${name}» ist ${actual} gross. Erlaubt sind höchstens ${limit} pro Datei.`;
    }
  }
};

/**
 * The admin panel sends its own language as `Accept-Language` with every form request, so this
 * is the language the editor reads the panel in.
 *
 * @param header - the request's `Accept-Language`, if any
 * @returns the locale to answer in, German when nothing matches
 */
export const localeFromAcceptLanguage = (header: string | null): Locale => {
  const language = header?.split(',')[0]?.split('-')[0]?.trim().toLowerCase();
  if (language === 'en' || language === 'fr') return language;
  return 'de';
};
