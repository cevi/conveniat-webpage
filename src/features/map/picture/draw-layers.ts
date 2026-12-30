/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access -- ESLint cannot resolve sharp's types */
import type { PlacedText, TextBlock } from '@/features/map/picture/label-text';
import {
  alignmentOf,
  boxOfText,
  drawTexts,
  layOutText,
  loadFonts,
  radialOffset,
} from '@/features/map/picture/label-text';
import type { MapFeature, SourcePart } from '@/features/map/picture/map-features';
import type { Point, Size } from '@/features/map/picture/projection';
import type { Color } from '@maplibre/maplibre-gl-style-spec';
import { expression, featureFilter, latest } from '@maplibre/maplibre-gl-style-spec';
import type { LayerSpecification } from 'maplibre-gl';
import sharp from 'sharp';

/*
Draws the layers of a MapLibre style into a picture, for the server, which has no WebGL. It knows
what the camp map uses: fills, lines, and names and icons that stand upright at a point. A layer of
another kind is left out.
*/

/** An icon as an SVG fragment that starts at 0,0. */
export interface MapImage extends Size {
  svg: string;
}

export interface LayersToDraw {
  layers: readonly LayerSpecification[];
  sources: Readonly<Record<string, SourcePart[]>>;
  images: ReadonlyMap<string, MapImage>;
  /** where the style has its fonts from */
  glyphs: string;
  /** shared definitions the icons refer to */
  definitions: string;
  zoom: number;
  size: Size;
}

export type Box = Point & Size;

/** A layer with its values at the zoom of the picture. */
interface EvaluatedLayer {
  layer: LayerSpecification;
  /** What a layout or paint property says about a feature. */
  valueOf: <T>(property: string, feature?: MapFeature) => T;
  features: { feature: MapFeature; outline: Point[] | undefined }[];
}

type PropertySpecifications = Record<
  string,
  Record<string, Parameters<typeof expression.normalizePropertyExpression>[2] | undefined>
>;

const evaluateLayer = (
  layer: LayerSpecification,
  sources: LayersToDraw['sources'],
  zoom: number,
): EvaluatedLayer => {
  // MapLibre picks the features, their texts and their icons once for a tile, at its whole zoom
  const tileZoom = Math.floor(zoom);
  const values = { ...layer.layout, ...layer.paint } as Record<string, unknown>;
  const cache = new Map<string, ReturnType<typeof expression.normalizePropertyExpression>>();
  const valueOf = <T>(property: string, feature?: MapFeature): T => {
    let value = cache.get(property);
    if (value === undefined) {
      const specifications = latest as unknown as PropertySpecifications;
      const specification =
        specifications[`layout_${layer.type}`]?.[property] ??
        specifications[`paint_${layer.type}`]?.[property];
      if (specification === undefined) throw new Error(`${layer.type} has no ${property}`);
      const given = values[property] ?? (specification as { default?: unknown }).default;
      value = expression.normalizePropertyExpression(given as never, property, specification);
      cache.set(property, value);
    }
    const isPickedOnce = property === 'text-field' || property === 'icon-image';
    return value.evaluate({ zoom: isPickedOnce ? tileZoom : zoom }, feature) as T;
  };

  if (!('source' in layer) || typeof layer.source !== 'string') {
    return { layer, valueOf, features: [] };
  }
  const { filter } = featureFilter(layer.filter, 'filter');
  const features = (sources[layer.source] ?? []).flatMap(({ outline, featuresOf }) =>
    featuresOf(layer['source-layer'])
      .filter((feature) => filter({ zoom: tileZoom }, feature))
      .map((feature) => ({ feature, outline })),
  );
  return { layer, valueOf, features };
};

/** The text or the name of an icon, which MapLibre wraps in classes of its own. */
const toText = (value: { toString: () => string } | null | undefined): string =>
  value?.toString() ?? '';

const isShown = (
  { layout, minzoom = 0, maxzoom = 24 }: LayerSpecification,
  zoom: number,
): boolean => layout?.visibility !== 'none' && zoom >= minzoom && zoom < maxzoom;

const toPath = (shape: readonly Point[][], isClosed: boolean): string =>
  shape
    .map(
      (points) =>
        `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${isClosed ? 'Z' : ''}`,
    )
    .join('');

const drawFills = ({ features, valueOf }: EvaluatedLayer): string =>
  features
    .filter(({ feature }) => feature.type === 3)
    .map(({ feature }) => {
      const color = valueOf<Color | undefined>('fill-color', feature);
      if (color === undefined) return '';
      const outline = valueOf<Color | undefined>('fill-outline-color', feature);
      return (
        `<path d="${toPath(feature.shape(), true)}" fill="${String(color)}" ` +
        `opacity="${valueOf<number>('fill-opacity', feature)}"` +
        `${outline === undefined ? '' : ` stroke="${String(outline)}"`}/>`
      );
    })
    .join('');

const drawLines = ({ layer, features, valueOf }: EvaluatedLayer, zoom: number): string => {
  // dashes belong to a tile and grow with it until the next zoom level
  const tileScale = 2 ** (zoom - Math.floor(zoom));
  const lines = new Map<Point[] | undefined, string[]>();
  for (const { feature, outline } of features) {
    const width = valueOf<number>('line-width', feature);
    const dashes = valueOf<number[] | undefined>('line-dasharray', feature);
    const line =
      `<path d="${toPath(feature.shape(), feature.type === 3)}" ` +
      `stroke="${String(valueOf<Color>('line-color', feature))}" stroke-width="${width}" ` +
      `stroke-linejoin="${valueOf<string>('line-join', feature)}" ` +
      `stroke-linecap="${valueOf<string>('line-cap', feature)}" ` +
      `opacity="${valueOf<number>('line-opacity', feature)}"` +
      `${dashes === undefined ? '' : ` stroke-dasharray="${dashes.map((dash) => dash * width * tileScale).join(' ')}"`}/>`;
    lines.set(outline, [...(lines.get(outline) ?? []), line]);
  }
  return Array.from(lines, ([outline, paths], index) => {
    if (outline === undefined) return `<g fill="none">${paths.join('')}</g>`;
    // without it, the ends of a line would be drawn twice where two tiles meet
    const clip = `${layer.id}-${index}`;
    return (
      `<clipPath id="${clip}"><path d="${toPath([outline], true)}"/></clipPath>` +
      `<g fill="none" clip-path="url(#${clip})">${paths.join('')}</g>`
    );
  }).join('');
};

/** A name, an icon or both at a point, before it is known whether there is room for them. */
interface MapSymbol {
  feature: MapFeature;
  at: Point;
  sortKey: number | undefined;
  text: string;
  image: MapImage | undefined;
}

const symbolsOf = (
  { features, valueOf }: EvaluatedLayer,
  images: LayersToDraw['images'],
): MapSymbol[] => {
  const symbols = features.flatMap(({ feature }) =>
    feature.shape().flatMap((points) =>
      points.map((at): MapSymbol => {
        const text = toText(valueOf('text-field', feature));
        const isUppercase = valueOf<string>('text-transform', feature) === 'uppercase';
        return {
          feature,
          at,
          sortKey: valueOf<number | undefined>('symbol-sort-key', feature),
          text: isUppercase ? text.toLocaleUpperCase() : text,
          image: images.get(toText(valueOf('icon-image', feature))),
        };
      }),
    ),
  );
  return symbols.toSorted((one, other) => (one.sortKey ?? 0) - (other.sortKey ?? 0));
};

interface PlacedSymbol {
  feature: MapFeature;
  icon?: (Box & { image: MapImage }) | undefined;
  text?: PlacedText | undefined;
}

const grow = ({ x, y, width, height }: Box, by: number): Box => ({
  x: x - by,
  y: y - by,
  width: width + 2 * by,
  height: height + 2 * by,
});

const overlaps = (one: Box, other: Box): boolean =>
  one.x < other.x + other.width &&
  other.x < one.x + one.width &&
  one.y < other.y + other.height &&
  other.y < one.y + one.height;

/** The places a name may take, the best one first. */
const textCandidates = (
  { feature, at }: MapSymbol,
  block: TextBlock,
  valueOf: EvaluatedLayer['valueOf'],
): PlacedText[] => {
  const look = {
    block,
    at,
    color: valueOf<Color>('text-color', feature),
    haloColor: valueOf<Color>('text-halo-color', feature),
    haloWidth: valueOf<number>('text-halo-width', feature),
  };
  const justify = valueOf<PlacedText['justify'] | 'auto'>('text-justify', feature);
  const variable = valueOf<string[] | undefined>('text-variable-anchor', feature);
  const toCandidate = (anchor: string, offset: Point): PlacedText => ({
    ...look,
    anchor,
    offset,
    justify:
      justify === 'auto'
        ? ((['left', 'center', 'right'] as const)[alignmentOf(anchor).x * 2] ?? 'center')
        : justify,
  });
  if (variable !== undefined) {
    const distance = valueOf<number>('text-radial-offset', feature);
    // MapLibre lines up the box around the name, not the name itself
    const padding = valueOf<number>('text-padding', feature) / block.size;
    return variable.map((anchor) => toCandidate(anchor, radialOffset(anchor, distance, padding)));
  }
  const [x = 0, y = 0] = valueOf<number[]>('text-offset', feature);
  return [toCandidate(valueOf<string>('text-anchor', feature), { x, y })];
};

/**
 * Finds the room for the names and icons of a layer. The first ones choose first, and what has no
 * room is left out.
 * @param taken what lies on the map already; the symbols placed here are added to it
 */
const placeSymbols = (
  symbols: readonly (MapSymbol & { block: TextBlock | undefined })[],
  valueOf: EvaluatedLayer['valueOf'],
  taken: Box[],
): PlacedSymbol[] =>
  symbols.flatMap((symbol): PlacedSymbol[] => {
    const { feature, at, image, block } = symbol;
    const isFree = (box: Box): boolean => !taken.some((other) => overlaps(box, other));

    const textPadding = valueOf<number>('text-padding', feature);
    const boxOf = (candidate: PlacedText): Box => grow(boxOfText(candidate), textPadding);
    const candidates = block === undefined ? [] : textCandidates(symbol, block, valueOf);
    let text = candidates.find((candidate) => isFree(boxOf(candidate)));

    let icon: PlacedSymbol['icon'];
    if (image !== undefined) {
      const scale = valueOf<number>('icon-size', feature);
      const [x = 0, y = 0] = valueOf<number[]>('icon-offset', feature);
      const [width, height] = [image.width * scale, image.height * scale];
      const box = {
        x: at.x + x * scale - width / 2,
        y: at.y + y * scale - height / 2,
        width,
        height,
      };
      const { values: paddings } = valueOf<{ values: number[] }>('icon-padding', feature);
      const padded = grow(box, paddings[0] ?? 0);
      const mayOverlap = valueOf<string | undefined>('icon-overlap', feature) === 'always';
      const needsText = candidates.length > 0 && !valueOf<boolean>('text-optional', feature);
      if ((mayOverlap || isFree(padded)) && (!needsText || text !== undefined)) {
        icon = { ...box, image };
        taken.push(padded);
      } else {
        // a name does not stand without its icon
        text = undefined;
      }
    }
    if (text !== undefined) taken.push(boxOf(text));
    return icon === undefined && text === undefined ? [] : [{ feature, icon, text }];
  });

const fontOf = ({ valueOf }: EvaluatedLayer, feature: MapFeature): string =>
  valueOf<string[]>('text-font', feature).join(',');

/** A layer whose names and icons have their place. */
interface LaidOutLayer extends EvaluatedLayer {
  symbols: PlacedSymbol[];
}

export interface LaidOutLayers {
  /** the first one at the bottom */
  layers: LaidOutLayer[];
  /** how many files of the fonts did not load */
  missing: number;
}

/**
 * Finds the room for all names and icons of the layers, the first layer at the bottom.
 * @param textScale how much larger the names are than the layers say
 */
export const layOutLayers = async ({
  layers,
  sources,
  images,
  glyphs,
  zoom,
  textScale = 1,
}: Omit<LayersToDraw, 'definitions' | 'size'> & {
  textScale?: number;
}): Promise<LaidOutLayers> => {
  const evaluated = layers
    .filter((layer) => isShown(layer, zoom))
    .map((layer) => {
      const values = evaluateLayer(layer, sources, zoom);
      return { ...values, symbols: layer.type === 'symbol' ? symbolsOf(values, images) : [] };
    });

  const { fonts, missing } = await loadFonts(
    glyphs,
    evaluated.flatMap((layer) =>
      layer.symbols.map(({ feature, text }) => ({ font: fontOf(layer, feature), text })),
    ),
  );

  // the topmost layer chooses its room first
  const taken: Box[] = [];
  const placed = evaluated.toReversed().map((layer): LaidOutLayer => {
    const { valueOf, symbols } = layer;
    const blocks = symbols.map((symbol) => {
      const { feature, text } = symbol;
      const style = {
        font: fontOf(layer, feature),
        size: valueOf<number>('text-size', feature) * textScale,
        maxWidth: valueOf<number>('text-max-width', feature),
        letterSpacing: valueOf<number>('text-letter-spacing', feature),
      };
      const block = text === '' ? undefined : layOutText(text, style, fonts);
      return { ...symbol, block: block?.width === 0 ? undefined : block };
    });
    return { ...layer, symbols: placeSymbols(blocks, valueOf, taken) };
  });
  return { layers: placed.toReversed(), missing };
};

/** Room for what reaches out of its own box: a line's width, a halo and the shadow of a badge. */
const REACH = 16;

const boxOfShape = (shape: readonly Point[][]): Box => {
  const xs = shape.flatMap((points) => points.map(({ x }) => x));
  const ys = shape.flatMap((points) => points.map(({ y }) => y));
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

/** Only what of the layers may be seen in a part of the map. A layer without any of it is left out. */
export const layersWithin = (layers: readonly LaidOutLayer[], part: Box): LaidOutLayer[] => {
  const isNear = (box: Box): boolean => overlaps(grow(box, REACH), part);
  return layers
    .map((layer) => ({
      ...layer,
      features:
        layer.layer.type === 'symbol'
          ? []
          : layer.features.filter(({ feature }) => isNear(boxOfShape(feature.shape()))),
      symbols: layer.symbols.flatMap(({ feature, icon, text }): PlacedSymbol[] => {
        const seen = {
          icon: icon !== undefined && isNear(icon) ? icon : undefined,
          text: text !== undefined && isNear(boxOfText(text)) ? text : undefined,
        };
        return seen.icon === undefined && seen.text === undefined ? [] : [{ feature, ...seen }];
      }),
    }))
    .filter(({ features, symbols }) => features.length > 0 || symbols.length > 0);
};

const contains = ({ x, y, width, height }: Box, at: Point): boolean =>
  at.x >= x && at.x <= x + width && at.y >= y && at.y <= y + height;

/** Whether a point is inside of a shape, by how often a line from it crosses the outline. */
const isInside = (shape: readonly Point[][], at: Point): boolean => {
  let crossings = 0;
  for (const points of shape) {
    for (const [index, from] of points.entries()) {
      const to = points[(index + 1) % points.length] ?? from;
      if (from.y > at.y === to.y > at.y) continue;
      if (at.x < from.x + ((at.y - from.y) / (to.y - from.y)) * (to.x - from.x)) crossings++;
    }
  }
  return crossings % 2 === 1;
};

const sizeOf = (feature: MapFeature): number => {
  const { width, height } = boxOfShape(feature.shape());
  return width * height;
};

const idsOf = (features: readonly MapFeature[]): string[] =>
  features.flatMap(({ properties: { id } }) => (typeof id === 'string' ? id : []));

/**
 * What is at a point of the map: the pins whose badge or name is there, the topmost first, or
 * without any the areas around it, the smallest first.
 * @returns the `id` of each
 */
export const idsAt = (layers: readonly LaidOutLayer[], at: Point): string[] => {
  const pins = layers
    .toReversed()
    .flatMap(({ symbols }) =>
      symbols
        .filter(
          ({ icon, text }) =>
            (icon !== undefined && contains(icon, at)) ||
            (text !== undefined && contains(boxOfText(text), at)),
        )
        .map(({ feature }) => feature),
    );
  const pinIds = idsOf(pins);
  if (pinIds.length > 0) return [...new Set(pinIds)];

  const areas = layers
    .filter(({ layer }) => layer.type === 'fill')
    .flatMap(({ features }) => features.map(({ feature }) => feature))
    .filter((feature) => isInside(feature.shape(), at));
  return idsOf(areas.toSorted((one, other) => sizeOf(one) - sizeOf(other)));
};

/** Draws a part of the map as pictures to put on top of each other, for sharp. */
const toOverlays = (
  layers: readonly LaidOutLayer[],
  { definitions, zoom, part }: { definitions: string; zoom: number; part: Box },
): object[] => {
  const { x, y, width, height } = part;
  // shapes are drawn as SVG and texts pixel by pixel, in the order of the layers
  const overlays: object[] = [];
  let shapes = '';
  const finishShapes = (): void => {
    if (shapes === '') return;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
      `viewBox="${x} ${y} ${width} ${height}"><defs>${definitions}</defs>${shapes}</svg>`;
    overlays.push({ input: Buffer.from(svg) });
    shapes = '';
  };
  for (const layer of layers) {
    const { symbols } = layer;
    switch (layer.layer.type) {
      case 'background': {
        const color = String(layer.valueOf<Color>('background-color'));
        shapes += `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${color}"/>`;
        break;
      }
      case 'fill': {
        shapes += drawFills(layer);
        break;
      }
      case 'line': {
        shapes += drawLines(layer, zoom);
        break;
      }
      default: {
        break;
      }
    }
    for (const { icon } of symbols) {
      if (icon === undefined) continue;
      const scale = icon.width / icon.image.width;
      shapes += `<g transform="translate(${icon.x.toFixed(2)} ${icon.y.toFixed(2)}) scale(${scale})">${icon.image.svg}</g>`;
    }
    const texts = symbols.flatMap(({ text }) =>
      text === undefined ? [] : { ...text, at: { x: text.at.x - x, y: text.at.y - y } },
    );
    if (texts.length === 0) continue;
    finishShapes();
    const pixels = new Uint8ClampedArray(width * height * 4);
    drawTexts(pixels, part, texts);
    overlays.push({ input: Buffer.from(pixels.buffer), raw: { width, height, channels: 4 } });
  }
  finishShapes();
  return overlays;
};

/** Draws a part of the map as a PNG that is see-through where the layers have nothing. */
export const drawTransparent = async (
  layers: readonly LaidOutLayer[],
  options: Parameters<typeof toOverlays>[1],
): Promise<Buffer> => {
  const { width, height } = options.part;
  const background = { r: 0, g: 0, b: 0, alpha: 0 };
  return (await sharp({ create: { width, height, channels: 4, background } })
    .composite(toOverlays(layers, options))
    .png()
    .toBuffer()) as Buffer;
};

/** Puts pictures next to each other on a see-through PNG. */
export const joinPictures = async (
  pictures: readonly { input: Buffer; left: number; top: number }[],
  { width, height }: Size,
): Promise<Buffer> =>
  (await sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([...pictures])
    .png()
    .toBuffer()) as Buffer;

export interface DrawnLayers {
  jpeg: Buffer;
  /** the `id` of every feature of the camp map that is drawn, by its shape or its icon */
  drawnIds: Set<string>;
  /** how many files of the fonts did not load */
  missing: number;
}

/** Draws the layers, the first one at the bottom. */
export const drawLayers = async ({
  definitions,
  size,
  ...toLayOut
}: LayersToDraw): Promise<DrawnLayers> => {
  const { layers, missing } = await layOutLayers(toLayOut);
  const drawn = layers.flatMap(({ layer, features, symbols }) => [
    ...(layer.type === 'fill' ? features : []),
    ...symbols.filter(({ icon }) => icon !== undefined),
  ]);
  const drawnIds = new Set(
    drawn.flatMap(({ feature: { properties } }) =>
      typeof properties['id'] === 'string' ? properties['id'] : [],
    ),
  );

  const { width, height } = size;
  const part = { x: 0, y: 0, ...size };
  const jpeg = await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
    .composite(toOverlays(layers, { definitions, zoom: toLayOut.zoom, part }))
    .jpeg({ quality: 85 })
    .toBuffer();
  return { jpeg, drawnIds, missing };
};
