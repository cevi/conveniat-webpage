import { fetchMapFile, MapFileError } from '@/features/map/picture/map-features';
import type { Point, Size } from '@/features/map/picture/projection';
import type { Color } from '@maplibre/maplibre-gl-style-spec';
import { PbfReader } from 'pbf';

/*
The names on the map, laid out and drawn like MapLibre does it. The fonts are swisstopo's own and
come as pictures of each letter, whose pixels hold the distance to the edge of the letter. One such
picture is therefore sharp at every size, and its outline can be any width.
*/

/** The size the letters are stored in. Everything here is laid out in it and scaled at the end. */
const EM = 24;
const LINE_HEIGHT = 1.2 * EM;
/** Pixels around a stored letter. */
const BORDER = 3;
/** How far MapLibre lifts the letters to have them in the middle of their line. */
const BASELINE_SHIFT = -17;
/** What it takes off the distance of a name above or below its point. */
const VARIABLE_BASELINE_SHIFT = 7;

/** The distance, of 1, at which the edge of a letter is, and how many pixels 1 stands for. */
const EDGE = 0.75;
const DISTANCE_RANGE = 8;
const SOFTNESS = 0.105;

interface Glyph {
  bitmap: Uint8Array;
  width: number;
  height: number;
  left: number;
  top: number;
  advance: number;
}

/** The letters of each font by code point. */
export type Fonts = ReadonlyMap<string, ReadonlyMap<number, Glyph>>;

const readGlyphs = (data: ArrayBuffer): Map<number, Glyph> => {
  const readGlyph = (tag: number, glyph: Glyph & { id: number }, pbf: PbfReader): void => {
    switch (tag) {
      case 1: {
        glyph.id = pbf.readVarint();
        break;
      }
      case 2: {
        glyph.bitmap = pbf.readBytes();
        break;
      }
      case 3: {
        glyph.width = pbf.readVarint();
        break;
      }
      case 4: {
        glyph.height = pbf.readVarint();
        break;
      }
      case 5: {
        glyph.left = pbf.readSVarint();
        break;
      }
      case 6: {
        glyph.top = pbf.readSVarint();
        break;
      }
      case 7: {
        glyph.advance = pbf.readVarint();
        break;
      }
      default: {
        break;
      }
    }
  };
  const readFont = (tag: number, into: Map<number, Glyph>, pbf: PbfReader): void => {
    if (tag !== 3) return;
    const empty = { id: 0, bitmap: new Uint8Array(), width: 0, height: 0, left: 0, top: 0 };
    const { id, ...glyph } = pbf.readMessage(readGlyph, { ...empty, advance: 0 });
    into.set(id, glyph);
  };
  const readFonts = (tag: number, into: Map<number, Glyph>, pbf: PbfReader): void => {
    if (tag === 1) pbf.readMessage(readFont, into);
  };
  return new PbfReader(data).readFields(readFonts, new Map<number, Glyph>());
};

/** The files that were loaded, by address. They never change, and there are only a few. */
const glyphFiles = new Map<string, Promise<Map<number, Glyph>>>();

const isNotFound = (error: unknown): boolean =>
  error instanceof MapFileError && error.status === 404;

/**
 * Loads a file of a font once. Its server stalls for some seconds at times, hence the second try. An
 * answer like 429 or 403 gets none, because swisstopo asks its clients to wait or to stop then.
 */
const loadGlyphs = (url: string): Promise<Map<number, Glyph>> => {
  const known = glyphFiles.get(url);
  if (known !== undefined) return known;
  const load = async (): Promise<Map<number, Glyph>> => {
    try {
      return readGlyphs(await fetchMapFile(url));
    } catch (error) {
      if (error instanceof MapFileError) throw error;
      return readGlyphs(await fetchMapFile(url));
    }
  };
  const glyphs = load();
  glyphFiles.set(url, glyphs);
  glyphs.catch(() => glyphFiles.delete(url));
  return glyphs;
};

/**
 * Loads the letters some texts are written with.
 * @param urlTemplate the `glyphs` of the map's style
 * @returns the fonts, and how many of their files did not load
 */
export const loadFonts = async (
  urlTemplate: string,
  texts: readonly { font: string; text: string }[],
): Promise<{ fonts: Fonts; missing: number }> => {
  // a file holds 256 letters
  const wanted = new Set(
    texts.flatMap(({ font, text }) =>
      Array.from(text, (letter) => `${font}/${(letter.codePointAt(0) ?? 0) >> 8}`),
    ),
  );
  const names = [...wanted];
  const files = await Promise.allSettled(
    names.map(async (file) => {
      const [font = '', block] = file.split('/');
      const first = Number(block) * 256;
      const url = urlTemplate
        .replace('{fontstack}', encodeURIComponent(font))
        .replace('{range}', `${first}-${first + 255}`);
      return { font, glyphs: await loadGlyphs(url) };
    }),
  );
  const fonts = new Map<string, Map<number, Glyph>>();
  let missing = 0;
  for (const [index, file] of files.entries()) {
    if (file.status === 'rejected') {
      // A font has no file for letters it does not know, like an emoji: no later try finds them.
      // The first block has the Latin letters, so without it the font itself is not there.
      const isFirstBlock = names[index]?.endsWith('/0') === true;
      if (isFirstBlock || !isNotFound(file.reason)) missing++;
      continue;
    }
    const { font, glyphs } = file.value;
    fonts.set(font, new Map([...(fonts.get(font) ?? []), ...glyphs]));
  }
  return { fonts, missing };
};

export interface TextStyle {
  font: string;
  size: number;
  /** in em */
  maxWidth: number;
  letterSpacing: number;
}

/** A text broken into lines, in the size of the stored letters. */
export interface TextBlock extends Size {
  size: number;
  lines: { glyphs: { glyph: Glyph; x: number }[]; width: number }[];
}

/** A line may end between these. */
const BREAK_AFTER = /[\s&)+\-/\u{AD}\u{B7}\u{2010}\u{2013}]/u;
const BREAK_BEFORE = '(';

interface Break {
  /** how many letters are before it */
  index: number;
  /** the width of the letters before it, without the spaces */
  x: number;
  previous?: Break | undefined;
  badness: number;
}

/**
 * Breaks a text into lines of about the same length, the last one rather shorter.
 * @returns how many letters are before the end of each line
 */
const breakLines = (
  letters: readonly string[],
  widthOf: (letter: string) => number,
  maxWidth: number,
): number[] => {
  const total = letters.reduce((sum, letter) => sum + widthOf(letter), 0);
  if (total <= maxWidth) return [letters.length];
  const target = total / Math.ceil(total / maxWidth);

  const breaks: Break[] = [];
  const evaluate = (index: number, x: number): Break => {
    const isLast = index === letters.length;
    const badnessOf = (width: number): number => {
      const raggedness = (width - target) ** 2;
      if (!isLast) return raggedness;
      return width < target ? raggedness / 2 : raggedness * 2;
    };
    let best: Break = { index, x, badness: badnessOf(x) };
    for (const previous of breaks) {
      const badness = badnessOf(x - previous.x) + previous.badness;
      if (badness <= best.badness) best = { index, x, previous, badness };
    }
    return best;
  };

  let x = 0;
  for (const [index, letter] of letters.entries()) {
    const mayBreak = letter === BREAK_BEFORE || BREAK_AFTER.test(letters[index - 1] ?? '');
    if (index > 0 && mayBreak) breaks.push(evaluate(index, x));
    if (letter.trim() !== '') x += widthOf(letter);
  }
  const ends: number[] = [];
  let last: Break | undefined = evaluate(letters.length, x);
  while (last !== undefined) {
    ends.unshift(last.index);
    last = last.previous;
  }
  return ends;
};

/** Lays a text out. A letter its font does not have is left out. */
export const layOutText = (text: string, style: TextStyle, fonts: Fonts): TextBlock => {
  const font = fonts.get(style.font);
  const spacing = style.letterSpacing * EM;
  const glyphOf = (letter: string): Glyph | undefined => font?.get(letter.codePointAt(0) ?? 0);
  const widthOf = (letter: string): number => {
    const glyph = glyphOf(letter);
    return glyph === undefined ? 0 : glyph.advance + spacing;
  };

  const letters = [...text];
  const ends = breakLines(letters, widthOf, style.maxWidth * EM);
  const lines = ends.map((end, index) => {
    let x = 0;
    const line = letters
      .slice(ends[index - 1] ?? 0, end)
      .join('')
      .trim();
    const glyphs = [...line].flatMap((letter) => {
      const glyph = glyphOf(letter);
      if (glyph === undefined) return [];
      const start = x;
      x += glyph.advance + spacing;
      return [{ glyph, x: start }];
    });
    return { glyphs, width: Math.max(0, x - spacing) };
  });
  return {
    size: style.size,
    lines,
    width: Math.max(0, ...lines.map(({ width }) => width)),
    height: lines.length * LINE_HEIGHT,
  };
};

/** The part of a text that is at its point: 0 is its left or top, 1 its right or bottom. */
export const alignmentOf = (anchor: string): Point => {
  const along = (start: string, end: string): number => {
    if (anchor.includes(start)) return 0;
    return anchor.includes(end) ? 1 : 0.5;
  };
  return { x: along('left', 'right'), y: along('top', 'bottom') };
};

/**
 * How far a text is from its point when it may stand on any side of it, in em.
 * @param anchor the side of the text that is at the point
 * @param distance the radius around the point that stays free
 * @param padding the room around the text
 */
export const radialOffset = (anchor: string, distance: number, padding: number): Point => {
  const align = alignmentOf(anchor);
  const [x, y] = [1 - 2 * align.x, 1 - 2 * align.y];
  const reach = (x !== 0 && y !== 0 ? distance / Math.SQRT2 : distance) + padding;
  return { x: x * reach, y: y * (reach - VARIABLE_BASELINE_SHIFT / EM) };
};

export interface PlacedText {
  block: TextBlock;
  /** where the point is that the text belongs to */
  at: Point;
  anchor: string;
  /** in em */
  offset: Point;
  justify: 'left' | 'center' | 'right';
  color: Color;
  haloColor: Color;
  haloWidth: number;
}

/** The box a text takes on the map, in pixels. */
export const boxOfText = ({
  block,
  at,
  anchor,
  offset,
}: Pick<PlacedText, 'block' | 'at' | 'anchor' | 'offset'>): Point & Size => {
  const scale = block.size / EM;
  const align = alignmentOf(anchor);
  return {
    x: at.x + (offset.x * EM - align.x * block.width) * scale,
    y: at.y + (offset.y * EM - align.y * block.height) * scale,
    width: block.width * scale,
    height: block.height * scale,
  };
};

const smoothstep = (from: number, to: number, value: number): number => {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return part * part * (3 - 2 * part);
};

/** The distance to the edge of a letter at a point of its picture, between its pixels. */
const sample = ({ bitmap, width, height }: Glyph, x: number, y: number): number => {
  const columns = width + 2 * BORDER;
  const rows = height + 2 * BORDER;
  const pixel = (column: number, row: number): number =>
    column < 0 || row < 0 || column >= columns || row >= rows
      ? 0
      : (bitmap[row * columns + column] ?? 0);
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const [right, down] = [x - column, y - row];
  return (
    ((pixel(column, row) * (1 - right) + pixel(column + 1, row) * right) * (1 - down) +
      (pixel(column, row + 1) * (1 - right) + pixel(column + 1, row + 1) * right) * down) /
    255
  );
};

const channelsOf = ({ r, g, b }: Color): number[] => [r * 255, g * 255, b * 255];

/** Puts a colour on top of a pixel of an RGBA picture. */
const paint = (
  pixels: Uint8ClampedArray,
  index: number,
  color: readonly number[],
  alpha: number,
): void => {
  const below = ((pixels[index + 3] ?? 0) / 255) * (1 - alpha);
  const total = alpha + below;
  if (total === 0) return;
  for (const [channel, value] of color.entries()) {
    pixels[index + channel] = (value * alpha + (pixels[index + channel] ?? 0) * below) / total;
  }
  pixels[index + 3] = total * 255;
};

/** Draws texts into an RGBA picture, each with a halo under its letters. */
export const drawTexts = (
  pixels: Uint8ClampedArray,
  { width, height }: Size,
  texts: readonly PlacedText[],
): void => {
  for (const { block, at, anchor, offset, justify, color, haloColor, haloWidth } of texts) {
    const scale = block.size / EM;
    const align = alignmentOf(anchor);
    const justification = alignmentOf(justify).x;
    const softness = SOFTNESS / scale;
    const haloEdge = (6 - haloWidth / scale) / DISTANCE_RANGE;

    const drawLetters = (edge: number, ink: Color): void => {
      const channels = channelsOf(ink);
      for (const [index, line] of block.lines.entries()) {
        const lineX = justification * (block.width - line.width) - align.x * block.width;
        const lineY =
          BASELINE_SHIFT + (index + 0.5) * LINE_HEIGHT - align.y * block.height + offset.y * EM;
        for (const { glyph, x } of line.glyphs) {
          // the top left corner of the letter's picture
          const left = at.x + (lineX + x + offset.x * EM + glyph.left - BORDER) * scale;
          const top = at.y + (lineY - glyph.top - BORDER) * scale;
          const right = Math.min(width, left + (glyph.width + 2 * BORDER) * scale);
          const bottom = Math.min(height, top + (glyph.height + 2 * BORDER) * scale);
          for (let row = Math.max(0, Math.floor(top)); row < bottom; row++) {
            for (let column = Math.max(0, Math.floor(left)); column < right; column++) {
              const distance = sample(
                glyph,
                (column + 0.5 - left) / scale - 0.5,
                (row + 0.5 - top) / scale - 0.5,
              );
              const alpha = smoothstep(edge - softness, edge + softness, distance);
              if (alpha > 0) paint(pixels, (row * width + column) * 4, channels, alpha);
            }
          }
        }
      }
    };
    if (haloWidth > 0) drawLetters(haloEdge, haloColor);
    drawLetters(EDGE, color);
  }
};
