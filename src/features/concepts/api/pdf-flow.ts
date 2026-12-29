import type { ConceptInline } from '@/features/concepts/types';
import { linkedText } from '@/features/concepts/utils/linked-text';

/*
The layout of the PDF export. pdfkit writes text at a place but cannot say beforehand how much
room a paragraph with bold words and links takes, which it takes to keep a topic together. So
everything is cut into rows of a known height first, and `PdfFlow` puts the rows on pages.
*/

export type PdfDocument = PDFKit.PDFDocument;

/** A line of text, a picture or a gap: what is never cut in two. */
export interface PdfRow {
  height: number;
  /** how wide its text is, to put it in the middle of a box */
  width?: number;
  draw: (x: number, y: number) => void;
}

/** Rows that belong together, with a coloured box around them or without one. */
export interface PdfSection {
  rows: PdfRow[];
  frame?: { fill: string; stroke: string; accent?: string; padding: number };
}

export const mm = (value: number): number => (value * 72) / 25.4;

export const PAGE = {
  left: mm(20),
  right: mm(190),
  width: mm(170),
  top: mm(18),
  bottom: mm(274),
} as const;

const PAGE_HEIGHT = PAGE.bottom - PAGE.top;

/** Characters Windows-1252 has beyond Latin-1, the rest of what Helvetica can draw. */
const WIN_ANSI_EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

const isDrawable = (character: string): boolean => {
  const code = character.codePointAt(0) ?? 0;
  return (
    (code >= 0x20 && code <= 0x7e) ||
    (code >= 0xa0 && code <= 0xff) ||
    WIN_ANSI_EXTRAS.has(character)
  );
};

/**
 * Text Helvetica can draw. A letter it does not know loses its accent, so "Šimić" stays readable
 * as "Šimic"; anything else, an emoji say, is a question mark.
 */
export const printable = (text: string): string =>
  Array.from(text.normalize('NFC'), (character) => {
    if (isDrawable(character)) return character;
    if (/\s/.test(character)) return ' ';
    const [base = ''] = character.normalize('NFD');
    return isDrawable(base) ? base : '?';
  }).join('');

export interface TextStyle {
  size: number;
  color: string;
  bold?: boolean;
  /** the name of a registered font, for a heading */
  font?: string;
  lineHeight?: number;
}

const LINK_COLOR = '#35598F';
/** A source, as on the page, see `concept-styles.ts`. */
const REFERENCE = { title: '#2F4037', chapter: '#53655B', fill: '#E9EEEB' } as const;
/** The room of the document symbol in front of a source, as a part of the size of its text. */
const SYMBOL_WIDTH = 1.15;

interface Run {
  text: string;
  font: string;
  color: string;
  href?: string;
  /** a word of a source, which has a grey ground; the first one starts with the symbol */
  reference?: 'start' | 'rest';
}

interface PlacedRun extends Run {
  x: number;
  width: number;
}

/** Cuts running text into words, each with the font and link it carries. */
const toRuns = (
  nodes: readonly ConceptInline[],
  style: TextStyle,
  resolveLink: (href: string) => string | undefined,
): (Run | 'break')[] => {
  const words = (text: string, run: Omit<Run, 'text'>): Run[] =>
    (text.match(/\s+|[^\s]+/g) ?? []).map((word) => ({ ...run, text: word }));
  const walk = (
    children: readonly ConceptInline[],
    context: { isBold: boolean; isItalic: boolean; href?: string },
  ): (Run | 'break')[] =>
    children.flatMap((node): (Run | 'break')[] => {
      switch (node.type) {
        case 'break': {
          return ['break'];
        }
        case 'strong': {
          return walk(node.children, { ...context, isBold: true });
        }
        case 'emphasis': {
          return walk(node.children, { ...context, isItalic: true });
        }
        case 'link': {
          const href = resolveLink(node.href);
          return walk(node.children, { ...context, ...(href === undefined ? {} : { href }) });
        }
        case 'reference': {
          const { href, title, chapter } = node;
          const mark = (text: string, color: string, font: string): Run[] =>
            words(printable(text), {
              color,
              font: style.font ?? font,
              reference: 'rest',
              ...(href === undefined ? {} : { href }),
            });
          return [
            ...mark(title, REFERENCE.title, 'Helvetica-Bold').map((run, index) =>
              index === 0 ? { ...run, reference: 'start' as const } : run,
            ),
            ...(chapter === undefined ? [] : mark(` ${chapter}`, REFERENCE.chapter, 'Helvetica')),
          ];
        }
        case 'added':
        case 'removed': {
          return walk(node.children, context);
        }
        default: {
          const weight = context.isBold ? 'Bold' : '';
          const slant = context.isItalic ? 'Oblique' : '';
          const suffix = `${weight}${slant}`;
          const family = node.type === 'code' ? 'Courier' : 'Helvetica';
          const font = style.font ?? `${family}${suffix === '' ? '' : `-${suffix}`}`;
          return printableLines(node.value).flatMap((line, index) => [
            ...(index === 0 ? [] : ['break' as const]),
            ...words(line, {
              font,
              color: context.href === undefined ? style.color : LINK_COLOR,
              ...(context.href === undefined ? {} : { href: context.href }),
            }),
          ]);
        }
      }
    });
  return walk(nodes, { isBold: style.bold === true, isItalic: false });
};

/** Markdown wraps a paragraph where its source does; only typed text keeps its line ends. */
const printableLines = (value: string): string[] =>
  value.split('\u2028').map((line) => printable(line));

const keepLineEnds = (text: string): string => text.replaceAll(/\r\n|\r|\n/g, '\u2028');

/** Plain text of a person as running text that keeps its line breaks. */
export const plainText = (text: string): ConceptInline[] => [
  { type: 'text', value: keepLineEnds(text) },
];

/** The same with its web addresses as links. */
export const plainTextWithLinks = (text: string): ConceptInline[] => linkedText(keepLineEnds(text));

/** A sheet with a folded corner and two lines, in front of a source. */
const drawDocument = (document_: PdfDocument, x: number, y: number, height: number): void => {
  const [width, fold] = [height * 0.78, height * 0.3];
  document_
    .moveTo(x, y)
    .lineTo(x + width - fold, y)
    .lineTo(x + width, y + fold)
    .lineTo(x + width, y + height)
    .lineTo(x, y + height)
    .closePath();
  for (const line of [0.52, 0.75]) {
    document_
      .moveTo(x + width * 0.25, y + height * line)
      .lineTo(x + width * 0.75, y + height * line);
  }
  document_.lineWidth(0.6).strokeColor(REFERENCE.chapter).stroke();
};

/** Breaks running text into rows of a width. */
export const textRows = (
  document_: PdfDocument,
  nodes: readonly ConceptInline[],
  width: number,
  style: TextStyle,
  resolveLink: (href: string) => string | undefined = (): undefined => undefined,
): PdfRow[] => {
  const symbolWidth = ({ reference }: Run): number =>
    reference === 'start' ? style.size * SYMBOL_WIDTH : 0;
  const measure = (run: Run): number =>
    document_.font(run.font).fontSize(style.size).widthOfString(run.text) + symbolWidth(run);

  const lines: PlacedRun[][] = [[]];
  let x = 0;
  const newLine = (): void => {
    lines.push([]);
    x = 0;
  };
  const place = (run: Run, runWidth: number): void => {
    lines.at(-1)?.push({ ...run, x, width: runWidth });
    x += runWidth;
  };

  for (const run of toRuns(nodes, style, resolveLink)) {
    if (run === 'break') {
      newLine();
      continue;
    }
    const isSpace = run.text.trim() === '';
    if (isSpace) {
      // a line never starts with a space
      if (x > 0) place({ ...run, text: ' ' }, measure({ ...run, text: ' ' }));
      continue;
    }
    const runWidth = measure(run);
    if (x > 0 && x + runWidth > width) newLine();
    if (runWidth <= width) {
      place(run, runWidth);
      continue;
    }
    // a word wider than the column, like a long address, is cut where the column ends
    let part = { ...run, text: '' };
    for (const character of run.text) {
      if (measure({ ...part, text: part.text + character }) > width - x && part.text !== '') {
        place(part, measure(part));
        newLine();
        part = { ...part, text: '', ...(run.reference === undefined ? {} : { reference: 'rest' }) };
      }
      part = { ...part, text: part.text + character };
    }
    place(part, measure(part));
  }

  const height = style.size * (style.lineHeight ?? 1.4);
  return lines.map((runs) => ({
    height,
    width: runs.reduce((end, run) => Math.max(end, run.x + run.width), 0),
    draw: (left, top): void => {
      for (const run of runs.filter(({ reference }) => reference !== undefined)) {
        document_.rect(left + run.x - 1.5, top - 0.5, run.width + 3, height - 1);
        document_.fill(REFERENCE.fill);
      }
      for (const run of runs) {
        const symbol = symbolWidth(run);
        if (symbol > 0) {
          const size = style.size * 0.8;
          drawDocument(document_, left + run.x + 0.5, top + (height - size) / 2 - 1.5, size);
        }
        document_
          .font(run.font)
          .fontSize(style.size)
          .fillColor(run.color)
          .text(run.text, left + run.x + symbol, top + (height - style.size) / 2, {
            lineBreak: false,
          });
        // `text` has a link option, but it only knows how wide a text is that it wrapped itself
        if (run.href?.startsWith('#') === true) {
          document_.goTo(left + run.x, top, run.width, height, run.href.slice(1));
        } else if (run.href !== undefined) {
          document_.link(left + run.x, top, run.width, height, run.href);
        }
      }
    },
  }));
};

export const gap = (height: number): PdfRow => ({ height, draw: (): void => {} });

/** Moves rows to the right, for a list or what stands beside a picture. */
export const indent = (rows: readonly PdfRow[], by: number): PdfRow[] =>
  rows.map(({ height, draw }) => ({ height, draw: (x, y): void => draw(x + by, y) }));

/** Draws something in front of the first of some rows, like the bullet of a list. */
export const withMarker = (
  rows: readonly PdfRow[],
  marker: (x: number, y: number, rowHeight: number) => void,
): PdfRow[] =>
  rows.map((row, index) =>
    index > 0
      ? row
      : {
          height: row.height,
          draw: (x, y): void => {
            marker(x, y, row.height);
            row.draw(x, y);
          },
        },
  );

/** How high some rows are together. */
export const heightOf = (rows: readonly PdfRow[]): number =>
  rows.reduce((sum, row) => sum + row.height, 0);

/** Puts sections on pages, one below the other. */
export class PdfFlow {
  private y: number = PAGE.top;

  constructor(private readonly document_: PdfDocument) {}

  private newPage(): void {
    this.document_.addPage();
    this.y = PAGE.top;
  }

  /** Starts a new page unless this much fits below what is there. */
  keep(height: number): void {
    if (this.y > PAGE.top && this.y + Math.min(height, PAGE_HEIGHT) > PAGE.bottom) this.newPage();
  }

  /**
   * Draws a section. One that fits on a page is kept in one piece; a longer one starts where it
   * stands and is cut between two rows, with its box closed on every page.
   */
  add({ rows, frame }: PdfSection): void {
    if (rows.length === 0) return;
    const padding = frame?.padding ?? 0;
    const total = heightOf(rows) + 2 * padding;
    if (total <= PAGE_HEIGHT) this.keep(total);
    else this.keep((rows[0]?.height ?? 0) + 2 * padding + mm(20));

    let rest = rows;
    while (rest.length > 0) {
      const room = PAGE.bottom - this.y - 2 * padding;
      let count = 0;
      let used = 0;
      for (const row of rest) {
        if (used + row.height > room && count > 0) break;
        used += row.height;
        count += 1;
      }
      const height = used + 2 * padding;
      if (frame !== undefined) {
        this.document_
          .roundedRect(PAGE.left, this.y, PAGE.width, height, 6)
          .lineWidth(0.8)
          .fillAndStroke(frame.fill, frame.stroke);
        if (frame.accent !== undefined) {
          this.document_.rect(PAGE.left, this.y + 3, 2.5, height - 6).fill(frame.accent);
        }
      }
      let top = this.y + padding;
      for (const row of rest.slice(0, count)) {
        row.draw(PAGE.left + padding, top);
        top += row.height;
      }
      this.y += height;
      rest = rest.slice(count);
      if (rest.length > 0) this.newPage();
    }
  }

  space(height: number): void {
    if (this.y > PAGE.top) this.y += height;
  }
}
