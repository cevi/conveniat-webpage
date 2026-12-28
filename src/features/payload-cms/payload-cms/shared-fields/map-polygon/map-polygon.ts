import type { Field } from 'payload';

export const MapPolygon: Field = {
  name: 'polygonCoordinates',
  label: {
    en: 'Polygon Coordinates',
    de: 'Polygon-Koordinaten',
    fr: 'Coordonnées du polygone',
  },
  type: 'json',
  // The map reads exactly this shape. The schema refuses any other one on save, and tells an
  // MCP client what to send.
  jsonSchema: {
    uri: 'a://b/map-polygon.json',
    fileMatch: ['a://b/map-polygon.json'],
    schema: {
      type: ['array', 'null'],
      description:
        'The corners of the area in order along its outline, at least 3. The outline closes by ' +
        'itself, so the first corner is not repeated at the end.',
      items: {
        type: 'object',
        properties: {
          longitude: { type: 'number', minimum: -180, maximum: 180 },
          latitude: { type: 'number', minimum: -90, maximum: 90 },
        },
        required: ['longitude', 'latitude'],
      },
    },
  },
  admin: {
    description: {
      en: 'Enter the coordinates for the polygon. A closed polygon requires at least 3 points.',
      de: 'Geben Sie die Koordinaten für das Polygon ein. Ein geschlossenes Polygon benötigt mindestens 3 Punkte.',
      fr: 'Saisissez les coordonnées du polygone. Un polygone fermé nécessite au moins 3 points.',
    },
    condition: (_, siblingData) => siblingData['annotationType'] === 'polygon',
    components: {
      Field: '@/features/payload-cms/payload-cms/shared-fields/map-polygon/map-polygon-field',
    },
  },
  required: false,
};
