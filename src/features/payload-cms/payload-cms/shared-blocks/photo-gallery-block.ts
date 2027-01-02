import type { Block } from 'payload';

/** Many photos at once, in rows that crop none of them; a tap opens one across the whole screen. */
export const photoGalleryBlock: Block = {
  slug: 'photoGallery',
  interfaceName: 'PhotoGalleryBlock',

  admin: {
    images: {
      thumbnail: { url: '/admin-block-images/photo-gallery-block.png', alt: 'Photo gallery block' },
    },
  },

  labels: {
    singular: { de: 'Fotogalerie', en: 'Photo gallery', fr: 'Galerie de photos' },
    plural: { de: 'Fotogalerien', en: 'Photo galleries', fr: 'Galeries de photos' },
  },

  fields: [
    {
      name: 'images',
      type: 'upload',
      relationTo: 'images',
      hasMany: true,
      required: true,
      label: { de: 'Bilder', en: 'Images', fr: 'Images' },
      admin: {
        isSortable: true,
        description: {
          de: 'Die Galerie zeigt alle Bilder untereinander. Setze sie bei vielen Bildern ans Ende der Seite, sonst ist der Inhalt darunter kaum zu erreichen.',
          en: 'The gallery shows all images one below the other. With many images, put it at the end of the page, or the content below it is hard to reach.',
          fr: 'La galerie affiche toutes les images les unes sous les autres. S’il y en a beaucoup, place-la à la fin de la page, sinon le contenu en dessous est difficile à atteindre.',
        },
      },
    },
  ],
};
