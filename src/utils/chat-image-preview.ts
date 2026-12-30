import { thumbHashToDataURL } from 'thumbhash';

/**
 * The blurred preview of a chat image as a small PNG for a CSS background.
 *
 * @param preview - the ThumbHash the message carries, in base64
 * @returns the CSS value, or undefined for an image without a preview or with a broken one
 */
export const previewBackground = (preview: string | undefined): string | undefined => {
  if (preview === undefined) return undefined;
  try {
    const hash = Uint8Array.from(atob(preview), (character) => character.codePointAt(0) ?? 0);
    return `url(${thumbHashToDataURL(hash)})`;
  } catch {
    return undefined;
  }
};
