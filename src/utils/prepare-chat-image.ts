import type { ChatImageDetails } from '@/lib/chat-images';
import { decodeImage, encodeJpeg, scaledSize } from '@/utils/image-file';
import { rgbaToThumbHash } from 'thumbhash';

/**
 * The long edge a chat photo is sent at. WhatsApp's standard quality uses the same, which is
 * sharp on a phone screen and a few hundred kilobytes over camp wifi instead of megabytes.
 */
export const CHAT_IMAGE_MAX_EDGE = 1600;

/** The JPEG quality a chat photo is sent at, in WhatsApp's range of roughly 70 to 80. */
export const CHAT_IMAGE_JPEG_QUALITY = 0.8;

/**
 * The picked image as it is sent in a chat: a JPEG whose long edge is at most
 * {@link CHAT_IMAGE_MAX_EDGE}, turned upright, and without its metadata, so a photo no longer
 * carries where it was taken. HEIC is converted too. A GIF goes as picked, because drawing it
 * would stop its animation.
 *
 * @param file - the image as the user picked it
 * @returns the image to upload
 */
export const prepareChatImage = async (file: File): Promise<File> => {
  if (file.type === 'image/gif') return file;
  const bitmap = await decodeImage(file);
  try {
    const jpeg = await encodeJpeg(bitmap, CHAT_IMAGE_MAX_EDGE, CHAT_IMAGE_JPEG_QUALITY);
    const name = file.name.replace(/\.[^./]*$/, '') || 'image';
    return new File([jpeg], `${name}.jpg`, { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
};

/** The longest edge an image may have to be turned into a ThumbHash. */
const THUMB_HASH_MAX_EDGE = 100;

const toThumbHash = (bitmap: ImageBitmap): string | undefined => {
  const { width, height } = scaledSize(bitmap.width, bitmap.height, THUMB_HASH_MAX_EDGE);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context === null) return undefined;
  context.drawImage(bitmap, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  return btoa(String.fromCodePoint(...rgbaToThumbHash(width, height, data)));
};

/**
 * What the message says about the image it sends, see `chatImageDetailsSchema`.
 *
 * @param image - the image as it is uploaded, from {@link prepareChatImage}
 * @returns undefined when the browser cannot read the image, which is sent all the same
 */
export const describeChatImage = async (image: File): Promise<ChatImageDetails | undefined> => {
  try {
    const bitmap = await decodeImage(image);
    try {
      const { width, height } = bitmap;
      return { width, height, preview: toThumbHash(bitmap) };
    } finally {
      bitmap.close();
    }
  } catch {
    return undefined;
  }
};
