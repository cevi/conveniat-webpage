import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { TextFieldSingleValidation } from 'payload';

/**
 * Whether a URL points to a page on lokalhelden.ch over HTTPS.
 */
export const isLokalheldenUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'lokalhelden.ch' || url.hostname === 'www.lokalhelden.ch')
    );
  } catch {
    return false;
  }
};

export const lokalheldenProjectUrlValidation: TextFieldSingleValidation = (value, options) => {
  const localeString = options.req.i18n.language;
  if (value === undefined || value === null || value === '') {
    return getValidationMessage(localeString, {
      en: 'Link is required.',
      de: 'Link ist erforderlich.',
      fr: 'Le lien est requis.',
    });
  }

  if (!isLokalheldenUrl(value)) {
    return getValidationMessage(localeString, {
      en: 'Please enter a link to a project on https://www.lokalhelden.ch.',
      de: 'Bitte gib einen Link zu einem Projekt auf https://www.lokalhelden.ch ein.',
      fr: 'Veuillez entrer un lien vers un projet sur https://www.lokalhelden.ch.',
    });
  }

  return true;
};
