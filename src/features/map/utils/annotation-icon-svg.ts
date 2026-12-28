import { getAnnotationIcon } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';
import type { ReactElement } from 'react';

type IconShape = readonly [tag: string, attributes: Readonly<Record<string, string | number>>];

/** What a lucide icon is: a component that hands its shapes on to a shared one. */
interface LucideIcon {
  render: (properties: object, reference: null) => ReactElement<{ icon: { node: IconShape[] } }>;
}

/**
 * The icon of a place as SVG shapes in a box of 24 by 24, drawn with the stroke around them.
 *
 * For images drawn on the server. The component that puts the shapes on a page is a client
 * component, which a Route Handler cannot render, so this takes the shapes it is given.
 *
 * @param icon the icon name stored on the annotation
 */
export const annotationIconSvg = (icon: string | null | undefined): string => {
  const component = getAnnotationIcon(icon as CampMapAnnotation['icon']) as unknown as LucideIcon;
  return component
    .render({}, null)
    .props.icon.node.map(([tag, attributes]) => {
      const list = Object.entries(attributes)
        // for React's lists, not for the shape
        .filter(([name]) => name !== 'key')
        .map(([name, value]) => `${name}="${value}"`);
      return `<${tag} ${list.join(' ')}/>`;
    })
    .join('');
};
