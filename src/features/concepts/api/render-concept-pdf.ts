import { flowRows } from '@/features/concepts/api/pdf-diagram';
import type { PdfDocument, PdfRow, PdfSection, TextStyle } from '@/features/concepts/api/pdf-flow';
import {
  gap,
  indent,
  mm,
  PAGE,
  PdfFlow,
  plainText,
  plainTextWithLinks,
  printable,
  textRows,
  withMarker,
} from '@/features/concepts/api/pdf-flow';
import { questionAnchor, topicAnchor, topicAnchorOf } from '@/features/concepts/markdown/anchors';
import type { ParsedConcept } from '@/features/concepts/markdown/parse-page';
import { pictureKeysIn } from '@/features/concepts/markdown/parse-page';
import { TASKS_PLACE } from '@/features/concepts/markdown/place-text';
import { visibleTopics } from '@/features/concepts/markdown/visible-topics';
import {
  conceptText,
  entryAuthor,
  formatConceptDate,
  formatConceptDateTime,
  formatConceptTime,
} from '@/features/concepts/texts';
import type {
  ConceptBlock,
  ConceptCell,
  ConceptClosing,
  ConceptEntry,
  ConceptFeedback,
  ConceptInline,
  ConceptMark,
  ConceptPassage,
  ConceptPicture,
  ConceptPin,
  ConceptQuestion,
} from '@/features/concepts/types';
import type { Locale } from '@/types/types';
import fs from 'node:fs';
import path from 'node:path';

/** A picture as pdfkit takes it, JPEG or PNG. */
export interface PdfPicture {
  data: Buffer;
  width: number;
  height: number;
}

export interface ConceptPdfInput {
  title: string;
  /** the page itself, which asks for a login; never a guest link */
  url: string;
  publishedAt: string | undefined;
  parsed: ParsedConcept;
  /** the numbers of the questions, by key */
  numbers: ReadonlyMap<string, number>;
  /** what the reader may see of the answers, or undefined for a PDF without any */
  feedback: ConceptFeedback | undefined;
  pictures: ReadonlyMap<string, PdfPicture>;
  /** PNG of the QR code, or undefined when the service did not answer */
  qrCode: Buffer | undefined;
  exportedAt: Date;
  locale: Locale;
}

const INK = '#22322A';
const HEADING = '#2F4037';
const MUTED = '#53655B';
const RULE = '#DBE3DE';

const BLUE = { text: '#35598F', fill: '#EEF3FB', stroke: '#C5D5EE', line: '#5F8BD0' } as const;
const BROWN = { text: '#7D5622', fill: '#FDF5E8', stroke: '#ECD5AE' } as const;
/** Only for what readers wrote, as on the page, see `concept-styles.ts`. */
const PINK = {
  text: '#7D1F55',
  fill: '#F9DCEA',
  stroke: '#CF6FA3',
  card: '#FDF3F8',
  cardStroke: '#EFC9DC',
} as const;
/** What readers wrote and is settled, see `concept-styles.ts`. */
const SETTLED = {
  text: '#6B5A63',
  fill: '#FFFFFF',
  stroke: '#A08C96',
  card: '#FFFFFF',
  cardStroke: '#DDD5D9',
} as const;
const readerColors = (isClosed: boolean): typeof PINK | typeof SETTLED =>
  isClosed ? SETTLED : PINK;
const GREEN = { text: '#33694E', fill: '#EDF6F0', stroke: '#C3DFCF' } as const;

const BODY: TextStyle = { size: 9.5, color: INK };
const SMALL: TextStyle = { size: 8.5, color: MUTED };
const PADDING = 10;
/** Half the size of the bubble of a comment. */
const BUBBLE = 7;

/** Draws the published text of a concept page, with or without what people wrote on it. */
export const renderConceptPdf = async (input: ConceptPdfInput): Promise<Buffer> => {
  const { locale, feedback, parsed } = input;
  const { default: PDFDocument } = await import('pdfkit');
  const document_: PdfDocument = new PDFDocument({
    size: 'A4',
    bufferPages: true,
    margins: { top: PAGE.top, left: PAGE.left, right: mm(20), bottom: 0 },
    info: { Title: input.title, Author: 'conveniat27' },
    lang: 'de',
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    document_.on('data', (chunk: Buffer) => chunks.push(chunk));
    document_.on('end', () => resolve(Buffer.concat(chunks)));
    document_.on('error', reject);
  });

  // The brand font is optional: a checkout without the asset still renders the PDF.
  const fontPath = path.join(process.cwd(), 'public', 'fonts', 'Montserrat-ExtraBold.ttf');
  const headingFont = fs.existsSync(fontPath) ? 'Montserrat-ExtraBold' : 'Helvetica-Bold';
  if (headingFont !== 'Helvetica-Bold') document_.registerFont(headingFont, fontPath);

  const topics = visibleTopics(parsed);
  const anchors = new Set([
    ...topics.map(({ key }) => topicAnchor(key)),
    ...parsed.questions.filter(({ archived }) => !archived).map(({ key }) => questionAnchor(key)),
  ]);
  const resolveLink = (href: string): string | undefined => {
    if (href.startsWith('#')) {
      // a link to a subheading leads to the topic it is in
      const anchor = topicAnchorOf(href.slice(1)) ?? href.slice(1);
      return anchors.has(anchor) ? `#${anchor}` : undefined;
    }
    return href.startsWith('/') ? new URL(href, input.url).href : href;
  };
  const rich = (
    nodes: readonly ConceptInline[],
    width: number,
    style: TextStyle = BODY,
  ): PdfRow[] => textRows(document_, nodes, width, style, resolveLink);
  const plain = (text: string, width: number, style: TextStyle = BODY): PdfRow[] =>
    textRows(document_, plainText(text), width, style);
  /** Marks a row as the place links to a topic or question lead to. */
  const anchored = (rows: PdfRow[], name: string): PdfRow[] =>
    withMarker(rows, (_x, y) => {
      document_.addNamedDestination(name, 'XYZ', PAGE.left, y - 10, null);
    });

  const numberAt = (number: number, color: string, x: number, y: number): void => {
    document_.font('Helvetica-Bold').fontSize(8).fillColor(color);
    const text = String(number);
    document_.text(text, x - document_.widthOfString(text) / 2, y - 3.7, { lineBreak: false });
  };
  /** The number of a step, a blue square around its middle. */
  const stepNumber = (number: number, x: number, y: number): void => {
    document_.roundedRect(x - 7.5, y - 7.5, 15, 15, 4).fill('#FFFFFF');
    document_.roundedRect(x - 6.5, y - 6.5, 13, 13, 3).lineWidth(0.8);
    document_.fillAndStroke('#DCE8FA', BLUE.line);
    numberAt(number, BLUE.text, x, y);
  };
  /** The number of a comment, a pink bubble with its tip at the bottom left, hollow and pale when settled. */
  const bubble = (pin: ConceptPin, x: number, y: number): void => {
    const [middleX, middleY] = [x + BUBBLE, y - BUBBLE];
    const colors = readerColors(pin.closed !== undefined);
    const shape = (radius: number, color: string): void => {
      document_.circle(middleX, middleY, radius).fill(color);
      document_.rect(middleX - radius, middleY, radius, radius).fill(color);
    };
    shape(BUBBLE + 1, '#FFFFFF');
    shape(BUBBLE, colors.stroke);
    shape(BUBBLE - 0.9, colors.fill);
    numberAt(pin.number, colors.text, middleX, middleY);
  };

  const entryRows = (entries: readonly ConceptEntry[], width: number): PdfRow[] =>
    entries.flatMap((entry) => [
      gap(4),
      ...rich(
        [
          { type: 'strong', children: [{ type: 'text', value: entryAuthor(entry, locale) }] },
          {
            type: 'text',
            value: `${entry.isGuest ? ` (${conceptText('guest', locale)})` : ''} ${formatConceptTime(entry.at, locale)}${entry.isEdited ? `, ${conceptText('edited', locale)}` : ''}`,
          },
        ],
        width,
        { ...SMALL, color: INK },
      ),
      ...rich(plainTextWithLinks(entry.text), width),
    ]);

  const pinsOf = (key: string): ConceptPin[] =>
    feedback?.pins.filter(({ picture }) => picture === key) ?? [];

  const captionRows = ({ caption, href }: ConceptPicture, width: number): PdfRow[] => {
    if (href === undefined) return caption === '' ? [] : plain(caption, width, SMALL);
    const text = caption === '' ? href : caption;
    return rich([{ type: 'link', href, children: plainText(text) }], width, SMALL);
  };

  const drawPicture = (
    { key, href }: ConceptPicture,
    width: number,
    height: number,
    x: number,
    y: number,
    marks: { number: number; mark: ConceptMark }[] = [],
  ): void => {
    const image = input.pictures.get(key);
    document_.save().roundedRect(x, y, width, height, 5).clip();
    if (image === undefined) document_.rect(x, y, width, height).fill('#F1F4F2');
    else document_.image(image.data, x, y, { width, height });
    document_.restore();
    document_.roundedRect(x, y, width, height, 5).lineWidth(0.6).strokeColor('#CFD9D3').stroke();
    for (const { number, mark } of marks) {
      const left = x + (mark.x / 100) * width;
      const top = y + (mark.y / 100) * height;
      const frameWidth = ((mark.width ?? 0) / 100) * width;
      if (mark.width !== undefined && mark.height !== undefined) {
        document_
          .roundedRect(left, top, frameWidth, (mark.height / 100) * height, 3)
          .lineWidth(1.4)
          .strokeColor(BLUE.line)
          .stroke();
      }
      stepNumber(number, left + frameWidth, top);
    }
    for (const pin of pinsOf(key)) {
      // the tip is on the spot, and the bubble stays in the picture
      const left = Math.min((pin.x / 100) * width, width - BUBBLE * 2);
      const top = Math.max((pin.y / 100) * height, BUBBLE * 2);
      bubble(pin, x + left, y + top);
    }
    const target = href === undefined ? undefined : resolveLink(href);
    if (target?.startsWith('#') === true) {
      document_.goTo(x, y, width, height, target.slice(1));
    } else if (target !== undefined) {
      document_.link(x, y, width, height, target);
    }
  };

  const sizeOf = (key: string, maxWidth: number, maxHeight: number): [number, number] => {
    const { width, height } = input.pictures.get(key) ?? { width: 4, height: 3 };
    const scale = Math.min(maxWidth / width, maxHeight / height);
    return [width * scale, height * scale];
  };

  /** Pictures side by side with their captions, a phone screenshot 40 mm wide. */
  const pictureRows = (pictures: readonly ConceptPicture[], width: number): PdfRow[] => {
    const space = mm(5);
    const lines: { picture: ConceptPicture; x: number; width: number; height: number }[][] = [[]];
    let x = 0;
    for (const picture of pictures) {
      const { width: own, height: ownHeight } = input.pictures.get(picture.key) ?? {
        width: 4,
        height: 3,
      };
      const [w, h] = sizeOf(picture.key, own > ownHeight ? mm(80) : mm(40), mm(95));
      if (x > 0 && x + w > width) {
        lines.push([]);
        x = 0;
      }
      lines.at(-1)?.push({ picture, x, width: w, height: h });
      x += w + space;
    }
    return lines.flatMap((line) => {
      if (line.length === 0) return [];
      const captions = line.map(({ picture, width: w }) => captionRows(picture, w));
      const captionHeight = Math.max(
        ...captions.map((rows) => rows.reduce((sum, row) => sum + row.height, 0)),
      );
      const pictureHeight = Math.max(...line.map(({ height }) => height));
      return [
        gap(4),
        {
          height: pictureHeight + 4 + captionHeight,
          draw: (left, top): void => {
            for (const [index, entry] of line.entries()) {
              drawPicture(entry.picture, entry.width, entry.height, left + entry.x, top);
              let y = top + entry.height + 4;
              for (const row of captions[index] ?? []) {
                row.draw(left + entry.x, y);
                y += row.height;
              }
            }
          },
        },
        gap(6),
      ];
    });
  };

  const tableRows = (
    { header, rows }: Extract<ConceptBlock, { type: 'table' }>,
    width: number,
  ): PdfRow[] => {
    const columns = Math.max(1, header.length, ...rows.map((row) => row.length));
    const columnWidth = width / columns;
    const toRow = (cells: readonly ConceptCell[], isHeader: boolean): PdfRow => {
      const content = cells.map(({ children }) =>
        rich(children, columnWidth - 8, { size: 8.5, color: INK, bold: isHeader }),
      );
      const height =
        8 + Math.max(0, ...content.map((lines) => lines.reduce((sum, row) => sum + row.height, 0)));
      return {
        height,
        draw: (x, y): void => {
          if (isHeader) document_.rect(x, y, width, height).fill('#F1F4F2');
          for (const [index, lines] of content.entries()) {
            let top = y + 4;
            for (const line of lines) {
              line.draw(x + index * columnWidth + 4, top);
              top += line.height;
            }
          }
          document_.moveTo(x, y + height).lineTo(x + width, y + height);
          document_.lineWidth(0.5).strokeColor(RULE).stroke();
        },
      };
    };
    return [toRow(header, true), ...rows.map((row) => toRow(row, false)), gap(8)];
  };

  const blockRows = (blocks: readonly ConceptBlock[], width: number): PdfRow[] =>
    blocks.flatMap((block): PdfRow[] => {
      switch (block.type) {
        case 'paragraph': {
          return [...rich(block.children, width), gap(5)];
        }
        case 'heading': {
          const size = block.level === 3 ? 11 : 9.5;
          return [
            gap(4),
            ...rich(block.children, width, { size, color: HEADING, bold: true }),
            gap(3),
          ];
        }
        case 'list': {
          return [
            ...block.items.flatMap((item, index) => {
              const rows = blockRows(item, width - 14);
              // the last gap of an item is smaller than the one below a paragraph
              const lines = rows.length > 1 ? rows.slice(0, -1) : rows;
              return [
                ...withMarker(indent(lines, 14), (x, y, height) => {
                  document_.font('Helvetica').fontSize(BODY.size).fillColor(INK);
                  document_.text(
                    block.ordered ? `${block.start + index}.` : '•',
                    x + (block.ordered ? 0 : 3),
                    y + (height - BODY.size) / 2,
                    { lineBreak: false },
                  );
                }),
                gap(3),
              ];
            }),
            gap(3),
          ];
        }
        case 'table': {
          return tableRows(block, width);
        }
        case 'quote': {
          return indent(blockRows(block.children, width - 12), 12);
        }
        case 'code': {
          return [
            ...textRows(document_, plainText(block.value), width, {
              size: 8.5,
              color: INK,
              font: 'Courier',
            }),
            gap(5),
          ];
        }
        case 'divider': {
          return [
            {
              height: 12,
              draw: (x, y): void => {
                document_.moveTo(x, y + 6).lineTo(x + width, y + 6);
                document_.lineWidth(0.5).strokeColor(RULE).stroke();
              },
            },
          ];
        }
        case 'pictures': {
          return pictureRows(block.pictures, width);
        }
        case 'steps': {
          const [pictureWidth, pictureHeight] = sizeOf(block.picture.key, mm(150), mm(110));
          const marks = block.steps.flatMap((step, index) =>
            step.marks.map((mark) => ({ number: index + 1, mark })),
          );
          return [
            ...blockRows(block.intro, width),
            gap(8),
            {
              height: pictureHeight + 4,
              draw: (x, y): void =>
                drawPicture(block.picture, pictureWidth, pictureHeight, x, y, marks),
            },
            ...captionRows(block.picture, width),
            gap(6),
            ...block.steps.flatMap((step, index) => [
              ...withMarker(indent(blockRows(step.children, width - 20), 20), (x, y, height) =>
                stepNumber(index + 1, x + 7, y + height / 2),
              ),
            ]),
          ];
        }
        case 'flow': {
          return flowRows(document_, block.steps, rich);
        }
        // a question and a box of the app team are sections of their own, a task is at the top
        case 'question':
        case 'appTeam':
        case 'task': {
          return [];
        }
      }
    });

  const innerWidth = PAGE.width - 2 * PADDING;
  const label = (text: string, color: string): PdfRow[] =>
    plain(text, innerWidth, { size: 8.5, color, bold: true });

  const readerFrame = (isClosed: boolean): NonNullable<PdfSection['frame']> => ({
    fill: readerColors(isClosed).card,
    stroke: readerColors(isClosed).cardStroke,
    accent: readerColors(isClosed).stroke,
    padding: PADDING,
  });

  const questionSection = (question: ConceptQuestion): PdfSection => {
    const state = feedback?.questions.find(({ key }) => key === question.key);
    const isClosed = state?.state === 'closed';
    const palette = isClosed ? GREEN : BLUE;
    const number = conceptText('question', locale, { n: input.numbers.get(question.key) ?? '' });
    const suffix =
      state === undefined || state.state === 'open' ? '' : `, ${conceptText(state.state, locale)}`;
    return {
      frame: { fill: palette.fill, stroke: palette.stroke, padding: PADDING },
      rows: [
        ...anchored(label(`${number.trim()}${suffix}`, palette.text), questionAnchor(question.key)),
        ...plain(question.title, innerWidth, { size: 11, color: HEADING, bold: true }),
        gap(4),
        // a settled question keeps its title
        ...(isClosed ? [] : blockRows(question.children, innerWidth)),
      ],
    };
  };

  /** The answers stand below the question in a box of their own: they are not part of the concept. */
  const answerSections = ({ key }: ConceptQuestion): PdfSection[] => {
    const { entries = [], state } = feedback?.questions.find((item) => item.key === key) ?? {};
    if (entries.length === 0) return [];
    return [
      {
        frame: readerFrame(state === 'closed'),
        rows: [
          ...label(
            conceptText('aboutQuestion', locale, { n: input.numbers.get(key) ?? '' }),
            readerColors(state === 'closed').text,
          ),
          ...entryRows(entries, innerWidth),
        ],
      },
    ];
  };

  const pinSections = (pins: readonly ConceptPin[]): PdfSection[] =>
    pins.map((pin) => {
      const caption =
        parsed.pictures.find(({ key }) => key === pin.picture)?.caption ?? pin.picture;
      return {
        frame: readerFrame(pin.closed !== undefined),
        rows: [
          ...withMarker(
            indent(
              label(
                `${conceptText('onPicture', locale, { n: pin.number, caption })}${pin.closed === undefined ? '' : `, ${conceptText('closed', locale)}`}`,
                readerColors(pin.closed !== undefined).text,
              ),
              18,
            ),
            (x, y, height) => bubble(pin, x, y + height / 2 + BUBBLE),
          ),
          ...entryRows(pin.entries, innerWidth),
        ],
      };
    });

  const passageSections = (passages: readonly ConceptPassage[]): PdfSection[] =>
    passages.map(({ number, quote, closed, entries }) => ({
      frame: readerFrame(closed !== undefined),
      rows: [
        ...label(
          `${conceptText('onPassage', locale, { n: number, quote })}${closed === undefined ? '' : `, ${conceptText('closed', locale)}`}`,
          readerColors(closed !== undefined).text,
        ),
        ...entryRows(entries, innerWidth),
      ],
    }));

  const flow = new PdfFlow(document_);

  const addPassages = (place: string): void => {
    const passages = feedback?.passages.filter((passage) => passage.place === place) ?? [];
    for (const section of passageSections(passages)) {
      flow.space(4);
      flow.add(section);
    }
  };

  // ── Head: title, QR code, version ──────────────────────────────────────────
  const qrSize = mm(24);
  const titleWidth = PAGE.width - qrSize - mm(12);
  if (input.qrCode !== undefined) {
    document_.image(input.qrCode, PAGE.right - qrSize, PAGE.top, {
      width: qrSize,
      link: input.url,
    });
    document_.font('Helvetica').fontSize(7.5).fillColor(MUTED);
    document_.text(
      conceptText('pdfCurrent', locale),
      PAGE.right - qrSize - 10,
      PAGE.top + qrSize + 3,
      {
        width: qrSize + 20,
        align: 'center',
        lineBreak: false,
      },
    );
  }
  const version =
    input.publishedAt === undefined
      ? conceptText('notPublished', locale)
      : conceptText('version', locale, { date: formatConceptDate(input.publishedAt, locale) });
  const headRows = [
    ...plain(input.title, titleWidth, {
      size: 19,
      color: HEADING,
      font: headingFont,
      lineHeight: 1.2,
    }),
    gap(6),
    ...plain(version, titleWidth, { size: 9.5, color: HEADING, bold: true }),
    // without the code the link leads to the current version, and it can be typed from paper
    ...(input.qrCode === undefined
      ? textRows(
          document_,
          [
            { type: 'text', value: `${conceptText('pdfCurrent', locale)}: ` },
            { type: 'link', href: input.url, children: [{ type: 'text', value: input.url }] },
          ],
          PAGE.width,
          BODY,
          (href) => href,
        )
      : []),
  ];
  const headHeight = headRows.reduce((sum, row) => sum + row.height, 0);
  const minimum = input.qrCode === undefined ? 0 : qrSize + 16;
  flow.add({ rows: [...headRows, gap(Math.max(8, minimum - headHeight))] });

  /** Who ticked a task and when; a guest may only be told when. */
  const doneText = ({ at, by, isViaClaude }: ConceptClosing): string => {
    const date = formatConceptTime(at, locale);
    return by === undefined
      ? conceptText('taskDone', locale, { date })
      : conceptText('taskDoneBy', locale, {
          name: entryAuthor({ by, isViaClaude }, locale),
          date,
        });
  };

  // ── Tasks and the state of every question ──────────────────────────────────
  const tasks = parsed.tasks.filter(({ archived }) => !archived);
  if (tasks.length > 0) {
    flow.add({
      frame: { fill: BROWN.fill, stroke: BROWN.stroke, padding: PADDING },
      rows: [
        ...label(conceptText('tasks', locale), BROWN.text),
        ...tasks.flatMap((task) => {
          const done = feedback?.tasks.find(({ key }) => key === task.key)?.done;
          const rows = [
            ...rich([{ type: 'strong', children: task.title }], innerWidth - 20),
            ...blockRows(task.children, innerWidth - 20),
            ...(done === undefined
              ? []
              : plain(doneText(done), innerWidth - 20, { ...SMALL, color: PINK.text })),
          ];
          return [
            gap(5),
            ...withMarker(indent(rows, 20), (x, y) => {
              document_.roundedRect(x, y + 1, 11, 11, 2.5).lineWidth(1.2);
              if (done === undefined) document_.fillAndStroke('#FFFFFF', '#B98F5E');
              else {
                document_.fillAndStroke('#F3DDB8', '#B98F5E');
                document_
                  .moveTo(x + 2.8, y + 6.8)
                  .lineTo(x + 4.8, y + 9)
                  .lineTo(x + 8.4, y + 4.4);
                document_.lineWidth(1.5).strokeColor(BROWN.text).stroke();
              }
            }),
          ];
        }),
      ],
    });
    addPassages(TASKS_PLACE);
    flow.space(8);
  }

  const numbered = parsed.questions
    .filter(({ archived }) => !archived)
    .map((question) => ({ ...question, number: input.numbers.get(question.key) ?? 0 }))
    .toSorted((one, other) => one.number - other.number);
  if (numbered.length > 0) {
    flow.add({
      rows: rich(
        [
          { type: 'strong', children: [{ type: 'text', value: conceptText('questions', locale) }] },
          ...numbered.flatMap(({ key, number }, index): ConceptInline[] => {
            const state = feedback?.questions.find((entry) => entry.key === key)?.state;
            return [
              { type: 'text', value: index === 0 ? ' ' : ', ' },
              {
                type: 'link',
                href: `#${questionAnchor(key)}`,
                children: [
                  {
                    type: 'text',
                    value: `${number}${state === undefined ? '' : ` ${conceptText(state, locale)}`}`,
                  },
                ],
              },
            ];
          }),
        ],
        PAGE.width,
      ),
    });
  }

  const addPins = (pictures: readonly string[]): void => {
    const pins = feedback?.pins.filter(({ picture }) => pictures.includes(picture)) ?? [];
    for (const section of pinSections(pins)) {
      flow.space(4);
      flow.add(section);
    }
  };

  /** Title, text and pictures up to the next box go on one page, the comments right below. */
  const addPart = (rows: PdfRow[], pictures: readonly string[]): void => {
    flow.add({ rows });
    addPins(pictures);
  };

  // ── The topics ─────────────────────────────────────────────────────────────
  for (const topic of topics) {
    flow.space(14);
    let rows: PdfRow[] = [
      {
        height: 10,
        draw: (x, y): void => {
          document_.moveTo(x, y).lineTo(x + PAGE.width, y);
          document_.lineWidth(1).strokeColor(RULE).stroke();
        },
      },
      ...anchored(
        plain(topic.title, PAGE.width, { size: 13.5, color: HEADING, font: headingFont }),
        topicAnchor(topic.key),
      ),
      gap(5),
    ];
    let pictures: string[] = [];
    for (const block of topic.blocks) {
      if (block.type === 'question' || block.type === 'appTeam') {
        addPart(rows, pictures);
        rows = [];
        pictures = [];
        flow.space(7);
        flow.add(
          block.type === 'question'
            ? questionSection(block)
            : {
                frame: { fill: '#F4F6F5', stroke: RULE, padding: PADDING },
                rows: [
                  ...label(conceptText('appTeam', locale), HEADING),
                  gap(3),
                  ...blockRows(block.children, innerWidth),
                ],
              },
        );
        if (block.type === 'question') {
          for (const section of answerSections(block)) {
            flow.space(4);
            flow.add(section);
          }
        }
        addPins(pictureKeysIn(block.children));
        flow.space(7);
        continue;
      }
      pictures.push(...pictureKeysIn([block]));
      rows.push(...blockRows([block], PAGE.width));
    }
    addPart(rows, pictures);
    addPassages(topic.key);
  }

  const shown = new Set(parsed.pictures.map(({ key }) => key));
  const former = feedback?.pins.filter(({ picture }) => !shown.has(picture)) ?? [];
  if (former.length > 0) {
    flow.space(14);
    flow.add({
      rows: plain(conceptText('formerPictures', locale), PAGE.width, {
        size: 13.5,
        color: HEADING,
        font: headingFont,
      }),
    });
    for (const section of pinSections(former)) {
      flow.space(4);
      flow.add(section);
    }
  }

  const places = new Set([
    ...topics.map(({ key }) => key),
    ...(tasks.length > 0 ? [TASKS_PLACE] : []),
  ]);
  const formerPassages = feedback?.passages.filter(({ place }) => !places.has(place)) ?? [];
  if (formerPassages.length > 0) {
    flow.space(14);
    flow.add({
      rows: plain(conceptText('formerPassages', locale), PAGE.width, {
        size: 13.5,
        color: HEADING,
        font: headingFont,
      }),
    });
    for (const section of passageSections(formerPassages)) {
      flow.space(4);
      flow.add(section);
    }
  }

  // ── Footer on every page ───────────────────────────────────────────────────
  const { start, count } = document_.bufferedPageRange();
  const footerTop = mm(283);
  const fitsFooter = (text: string): boolean => document_.widthOfString(text) <= PAGE.width * 0.5;
  /** The title with the version behind it. A long title is cut, the version never. */
  const footerTitle = (): string => {
    const rest = `, ${version}`;
    let title = printable(input.title);
    if (fitsFooter(`${title}${rest}`)) return `${title}${rest}`;
    while (title !== '' && !fitsFooter(`${title}…${rest}`)) title = title.slice(0, -1);
    return `${title.trimEnd()}…${rest}`;
  };
  const exported = conceptText('pdfExported', locale, {
    date: formatConceptDateTime(input.exportedAt, locale),
  });
  for (let index = start; index < start + count; index += 1) {
    document_.switchToPage(index);
    document_.moveTo(PAGE.left, footerTop - 6).lineTo(PAGE.right, footerTop - 6);
    document_.lineWidth(0.6).strokeColor(RULE).stroke();
    document_.font('Helvetica').fontSize(7.5).fillColor(MUTED);
    document_.text(footerTitle(), PAGE.left, footerTop, { lineBreak: false });
    document_.text(exported, PAGE.left + PAGE.width * 0.52, footerTop, { lineBreak: false });
    const page = conceptText('pdfPage', locale, { n: index - start + 1, total: count });
    document_.text(page, PAGE.right - document_.widthOfString(page), footerTop, {
      lineBreak: false,
    });
  }

  document_.end();
  return finished;
};
