import { lokalheldenProjectUrlValidation } from '@/features/payload-cms/payload-cms/utils/lokalhelden-validation';
import type { Block } from 'payload';

/**
 * Places the project widget of a lokalhelden.ch crowdfunding project on a page.
 *
 * lokalhelden offers the widget as a snippet of HTML with a script tag. The
 * block stores the two values that snippet carries, not the snippet itself, so
 * no editor-supplied markup or script ever reaches the page.
 */
export const lokalheldenWidgetBlock: Block = {
  slug: 'lokalheldenWidget',
  interfaceName: 'LokalheldenWidgetBlock',
  admin: {
    images: {
      thumbnail: {
        url: '/admin-block-images/lokalhelden-widget-block.png',
        alt: 'lokalhelden.ch widget block',
      },
    },
  },
  labels: {
    singular: {
      de: 'lokalhelden.ch-Widget',
      en: 'lokalhelden.ch widget',
      fr: 'Widget lokalhelden.ch',
    },
    plural: {
      de: 'lokalhelden.ch-Widgets',
      en: 'lokalhelden.ch widgets',
      fr: 'Widgets lokalhelden.ch',
    },
  },
  fields: [
    {
      name: 'projectId',
      type: 'number',
      required: true,
      min: 1,
      label: {
        de: 'Projektnummer',
        en: 'Project number',
        fr: 'Numéro du projet',
      },
      admin: {
        description: {
          de: 'Steht im Widget-Code des Projekts bei data-id, z.B. 27125 in data-id="27125".',
          en: 'Found in the project’s widget code under data-id, e.g. 27125 in data-id="27125".',
          fr: 'Figure dans le code du widget du projet sous data-id, par ex. 27125 dans data-id="27125".',
        },
      },
    },
    {
      name: 'projectUrl',
      type: 'text',
      required: true,
      validate: lokalheldenProjectUrlValidation,
      label: {
        de: 'Link zum Projekt',
        en: 'Link to the project',
        fr: 'Lien vers le projet',
      },
      admin: {
        description: {
          de: 'z.B. https://www.lokalhelden.ch/conveniat27-mir-sind-cevi. Wird angezeigt, falls das Widget nicht laden kann.',
          en: 'e.g. https://www.lokalhelden.ch/conveniat27-mir-sind-cevi. Shown when the widget cannot load.',
          fr: 'par ex. https://www.lokalhelden.ch/fr/conveniat27-mir-sind-cevi. Affiché si le widget ne peut pas se charger.',
        },
      },
    },
  ],
};
