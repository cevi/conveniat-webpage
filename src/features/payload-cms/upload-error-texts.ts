import type { StaticTranslationString } from '@/types/types';

/**
 * What the upload router tells a user when it refuses an image, by reason. The router throws the
 * reason with `createErrorThrower`, and `useUserUpload` translates it with `userErrorMessage`.
 */
export const uploadErrorTexts = {
  tooManyUploads: {
    de: 'Du hast gerade sehr viele Bilder hochgeladen. Versuche es in ein paar Minuten nochmals.',
    en: 'You have just uploaded a lot of images. Please try again in a few minutes.',
    fr: "Tu viens de téléverser beaucoup d'images. Réessaie dans quelques minutes.",
  },
  tooManyRequests: {
    de: 'Das waren gerade sehr viele Anfragen. Versuche es in ein paar Minuten nochmals.',
    en: 'That was a lot of requests just now. Please try again in a few minutes.',
    fr: "C'étaient beaucoup de demandes d'un coup. Réessaie dans quelques minutes.",
  },
  tooBusy: {
    de: 'Gerade reichen sehr viele Leute Bilder ein. Versuche es in einer Minute nochmals, das Hochladen geht dann schneller.',
    en: 'A lot of people are submitting images right now. Please try again in a minute, the upload will be faster then.',
    fr: "Beaucoup de personnes envoient des images en ce moment. Réessaie dans une minute, l'envoi sera alors plus rapide.",
  },
  termsChanged: {
    de: 'Die Bedingungen wurden in der Zwischenzeit geändert. Lade die Seite neu und bestätige sie nochmals.',
    en: 'The terms have changed in the meantime. Reload the page and agree to them again.',
    fr: 'Les conditions ont été modifiées entre-temps. Recharge la page et accepte-les à nouveau.',
  },
  fileTooLarge: {
    de: 'Das Bild ist zu gross. Es darf höchstens 50 MB haben. Lade bitte ein kleineres Foto hoch.',
    en: 'The image is too large. It may be at most 50 MB. Please upload a smaller photo.',
    fr: "L'image est trop grande, elle ne doit pas dépasser 50 Mo. Téléverse une photo plus petite.",
  },
  wrongFileType: {
    de: 'Dieses Bildformat wird nicht unterstützt. Bitte lade ein anderes Foto hoch.',
    en: 'This image format is not supported. Please upload a different photo.',
    fr: "Ce format d'image n'est pas pris en charge. Téléverse une autre photo.",
  },
  imageTooSmall: {
    de: 'Das Bild ist zu klein. Es muss mindestens 1920 × 1080 Pixel haben, im Quer- oder Hochformat.',
    en: 'The image is too small. It must measure at least 1920 × 1080 pixels, in landscape or portrait.',
    fr: "L'image est trop petite. Elle doit mesurer au moins 1920 × 1080 pixels, en paysage ou en portrait.",
  },
  corruptedImage: {
    de: 'Das Bild konnte nicht gelesen werden. Es ist vielleicht beschädigt oder kein unterstütztes Bildformat. Lade bitte ein anderes Foto hoch.',
    en: 'The image could not be read. It may be damaged or not a supported image format. Please upload a different photo.',
    fr: "L'image n'a pas pu être lue. Elle est peut-être endommagée ou ce n'est pas un format d'image pris en charge. Téléverse une autre photo.",
  },
  alreadyUploaded: {
    de: 'Dieses Bild wurde bereits hochgeladen.',
    en: 'This image has already been uploaded.',
    fr: 'Cette image a déjà été téléchargée.',
  },
} satisfies Record<string, StaticTranslationString>;
