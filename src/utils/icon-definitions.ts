import type { Metadata, MetadataRoute } from 'next';

interface IconDefinition {
  src: string;
  sizes: string;
  type: string;
  purpose?: 'any' | 'maskable' | 'monochrome';
}

/**
 * The square icons of the app: the logo on a solid background, kept inside the maskable safe
 * zone, so the same files serve a launcher that masks them and one that does not.
 */
const squareIcons: Array<Pick<IconDefinition, 'src' | 'sizes'>> = [
  { src: '/web-app-manifest-192x192.png', sizes: '192x192' },
  { src: '/web-app-manifest-512x512.png', sizes: '512x512' },
];

const appleIcon: Pick<IconDefinition, 'src' | 'sizes'> = {
  src: '/apple-touch-icon.png',
  sizes: '180x180',
};

/**
 * The icon definitions for the manifest.webmanifest.
 *
 * The square icons go in once as `any` and once as `maskable`: the Android launcher masks a
 * `maskable` icon into the shape of its choice, and shrinks an `any` icon onto a disc of its own
 * when no `maskable` one exists (#2193).
 */
export const manifestIconDefinitions: NonNullable<MetadataRoute.Manifest['icons']> = [
  ...squareIcons.flatMap((icon): IconDefinition[] => [
    { ...icon, type: 'image/png', purpose: 'any' },
    { ...icon, type: 'image/png', purpose: 'maskable' },
  ]),
  { ...appleIcon, type: 'image/png' },
];

/**
 * The icon definitions for the html metadata icons. The maskable variants stay in the manifest:
 * a `<link rel="icon">` is never masked, and repeating them would only add tags.
 */
export const metadataIconDefinitions: NonNullable<Metadata['icons']> = [
  ...squareIcons,
  appleIcon,
].map(({ src, ...icon }) => ({ ...icon, type: 'image/png', url: src }));
