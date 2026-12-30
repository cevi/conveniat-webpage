import { uploadInputShape, type UploadPolicy } from '@/lib/upload-policy';
import type { StaticTranslationString } from '@/types/types';
import { z } from 'zod';

/**
 * Image types a chat bubble renders with a plain `<img>`, each stored under its own extension.
 * SVG is left out on purpose: it can carry script and would be served from the bucket as is.
 */
export const CHAT_IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
} as const;

export type ChatImageContentType = keyof typeof CHAT_IMAGE_EXTENSIONS;

/** An image in the chat list, behind its icon. */
export const imagePreviewText: StaticTranslationString = {
  de: 'Bild',
  en: 'Image',
  fr: 'Image',
};

/**
 * The line a push and the in-app banner show for an image, whose content is only its storage
 * key. A sentence rather than "Anna: Bild", the way Teams and Google Messages word it.
 *
 * @param senderName - who sent the image; without one the line is just "Bild"
 * @returns the line in every locale
 */
export const imageSentText = (senderName: string): StaticTranslationString => {
  const name = senderName.trim();
  if (name === '') return imagePreviewText;
  return {
    de: `${name} hat ein Bild gesendet`,
    en: `${name} sent an image`,
    fr: `${name} a envoyé une image`,
  };
};

/**
 * The composer sends a photo as a JPEG of a few hundred kilobytes, see `prepareChatImage`. A GIF
 * goes as picked, and so does every image from a browser on an older release, so this still has
 * to fit a full-size phone photo.
 */
export const CHAT_IMAGE_MAX_BYTES = 20 * 1024 * 1024;

/** What an image sent in a chat may be. */
export const CHAT_IMAGE_UPLOAD: UploadPolicy<ChatImageContentType> = {
  extensions: CHAT_IMAGE_EXTENSIONS,
  maxBytes: CHAT_IMAGE_MAX_BYTES,
};

/**
 * Whether a picked file's type can be uploaded into a chat.
 *
 * @param type - the MIME type the browser reports for the file
 * @returns true for the raster types listed in `CHAT_IMAGE_EXTENSIONS`
 */
export const isChatImageContentType = (type: string): type is ChatImageContentType =>
  Object.hasOwn(CHAT_IMAGE_EXTENSIONS, type);

/** Input of the procedures that hand out an upload URL for a chat image. */
export const chatImageUploadInputSchema = z.object({
  chatId: z.uuid(),
  ...uploadInputShape(CHAT_IMAGE_UPLOAD),
});

/**
 * What a message says about its image beside the storage key, so that the chat keeps the image's
 * space free before it has loaded. Absent in messages from before it was sent along, and when the
 * sender's browser could not read the image.
 */
export const chatImageDetailsSchema = z.object({
  width: z.number().int().positive().max(100_000),
  height: z.number().int().positive().max(100_000),
  /** A ThumbHash in base64: the image in some 25 bytes, drawn blurred until it has loaded. */
  preview: z.base64().max(64).optional(),
});

export type ChatImageDetails = z.infer<typeof chatImageDetailsSchema>;

/**
 * Reads the details back from a stored message, or from one a phone cached.
 *
 * @param payload - the message payload, whatever it holds
 * @returns the details, or undefined when the message has none
 */
export const readChatImageDetails = (payload: unknown): ChatImageDetails | undefined =>
  chatImageDetailsSchema.safeParse(payload).data;

export type ChatImageUploadInput = z.infer<typeof chatImageUploadInputSchema>;

/**
 * The key prefix every image of a chat is stored under. Downloads are limited to it, so a
 * signed link for one chat never reaches anything else in the shared bucket.
 *
 * @param chatId - the chat the image was sent in
 * @returns `chat-images/<chatId>/`
 */
export const chatImageKeyPrefix = (chatId: string): string => `chat-images/${chatId}/`;

/**
 * Whether `key` names an image directly under the chat's own prefix. The rest may not
 * contain a slash or start with a dot, so `..` cannot step out of it once a browser
 * normalises the URL path.
 *
 * @param key - the S3 key a message or a download asks for
 * @param chatId - the chat the image has to belong to
 * @returns true for a key such as `chat-images/<chatId>/1719830400000-k3j9x2.jpg`
 */
export const isImageKeyOfChat = (key: string, chatId: string): boolean => {
  const prefix = chatImageKeyPrefix(chatId);
  if (!key.startsWith(prefix)) return false;
  return /^[^./][^/]*$/.test(key.slice(prefix.length));
};
