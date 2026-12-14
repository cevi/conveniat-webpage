import type {
  RegionReport,
  RegionRow,
} from '@/features/payload-cms/payload-cms/region-report/region-report';
import {
  HOLIDAYS,
  REGISTRATION_DEADLINE,
  hofTarget,
  openTimeBetween,
} from '@/features/payload-cms/payload-cms/region-report/region-report';
import { WITHOUT_REGION } from '@/features/payload-cms/payload-cms/region-report/region-report-forecast';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Renders the regional registration report as a PDF.
 *
 * Like `render-weekly-report` this file only decides what the numbers look like on a page. Every
 * sentence that interprets a number is built from it, because the report goes out unread.
 */

const ACCENT = '#47564C';
const INK = '#1C2321';
const MUTED = '#5D6D7E';
const RULE = '#E5E7E9';
const SOFT = '#E8ECE8';
const MIDDLE = '#C8D0CB';

const mm = (value: number): number => (value * 72) / 25.4;

const LEFT = mm(20);
const RIGHT = mm(190);
const WIDTH = RIGHT - LEFT;
const TOP = mm(32);
const BOTTOM = mm(272);

const PROGRESS_LABELS: Record<string, string> = {
  nicht_gestartet: 'Noch nicht gestartet',
  intern_angelaufen: 'Intern angelaufen, noch niemand im Anmeldesystem',
  erste_anmeldungen: 'Läuft, erste Anmeldungen sind im System',
  weitgehend_abgeschlossen: 'Weitgehend abgeschlossen',
};

const PARENTS_LABELS: Record<string, string> = {
  durchgefuehrt: 'Bereits informiert',
  geplant: 'Geplant',
  nein: 'Noch nicht',
};

const WISH_LABELS: Record<string, string> = {
  elternbrief: 'Elternbrief zum Weitergeben',
  werbematerial: 'Flyer, Plakate, Social-Media-Vorlagen',
  praesentation_elternabend: 'Präsentation für den Elternabend',
  erklaerung_anmeldung: 'Erklärung zum Anmeldeprozess',
  finanzielle_unterstuetzung: 'Informationen zu finanzieller Unterstützung',
  kontakt_ok: 'Persönlicher Kontakt mit dem OK',
};

const zurichDate = (date: Date, options: Intl.DateTimeFormatOptions): string =>
  date.toLocaleDateString('de-CH', { timeZone: 'Europe/Zurich', ...options });
const formatDate = (date: Date): string =>
  zurichDate(date, { day: '2-digit', month: '2-digit', year: 'numeric' });
const formatDay = (date: Date): string => zurichDate(date, { day: '2-digit', month: '2-digit' });
const formatLongDate = (date: Date): string =>
  zurichDate(date, { day: 'numeric', month: 'long', year: 'numeric' });

/** 4826 as 4'826, with the plain apostrophe the PDF fonts have. */
const formatNumber = (value: number): string =>
  String(Math.round(value)).replaceAll(/\B(?=(\d{3})+$)/g, "'");
const roundTo = (value: number, step: number): number => Math.round(value / step) * step;
const formatGrowth = (value: number): string =>
  `${value < 0 ? '-' : '+'}${formatNumber(Math.abs(value))}`;
const formatShare = (part: number, whole: number): string =>
  whole === 0 ? '–' : `${String(Math.round((part / whole) * 100))} %`;
const countNoun = (count: number, one: string, many: string): string =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;

const join = (names: readonly string[]): string =>
  names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} und ${names.at(-1) ?? ''}`;

/** A round step that cuts an axis into about five parts. */
function axisStep(max: number): number {
  const raw = Math.max(max, 1) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const factor = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= raw) ?? 10;
  return Math.max(1, factor * magnitude);
}

const ticksUpTo = (max: number): number[] => {
  const step = axisStep(max);
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, index) => index * step);
};

/** Which points of a long series get a label: as many as fit, and always the last. */
const labelledPoints = (count: number, atMost: number): Set<number> => {
  const step = Math.max(1, Math.ceil((count - 1) / (atMost - 1)));
  const labelled = new Set<number>();
  for (let index = count - 1; index >= 0; index -= step) labelled.add(index);
  return labelled;
};

interface Column {
  label: string;
  width: number;
  align?: 'left' | 'right';
}

type Pdf = PDFKit.PDFDocument;

export async function renderRegionReportPdf(report: RegionReport): Promise<Buffer> {
  const { default: PDFDocument } = await import('pdfkit');

  return new Promise<Buffer>((resolve, reject) => {
    const buffers: Buffer[] = [];
    const document_: Pdf = new PDFDocument({
      size: 'A4',
      bufferPages: true,
      margins: { top: TOP, left: LEFT, right: mm(20), bottom: mm(8) },
      info: { Title: 'Anmeldestand nach Regionen', Author: 'conveniat27' },
    });
    document_.on('data', (chunk: Buffer) => buffers.push(chunk));
    document_.on('end', () => resolve(Buffer.concat(buffers)));
    document_.on('error', reject);

    // The brand font is optional: a checkout without the asset still renders a report.
    const fontPath = path.join(process.cwd(), 'public', 'fonts', 'Montserrat-ExtraBold.ttf');
    const headingFont = fs.existsSync(fontPath) ? 'Montserrat-ExtraBold' : 'Helvetica-Bold';
    if (headingFont !== 'Helvetica-Bold') document_.registerFont(headingFont, fontPath);
    const logoPath = path.join(process.cwd(), 'public', 'logo-conveniat27.png');
    const hasLogo = fs.existsSync(logoPath);

    let y = TOP;
    const startPage = (): void => {
      document_.addPage();
      y = TOP;
    };
    const keep = (height: number): void => {
      if (y + height > BOTTOM) startPage();
    };

    /** One label at an exact place, never wrapped and never moving the cursor. */
    const label = (
      text: string,
      x: number,
      top: number,
      options: {
        width?: number;
        align?: 'left' | 'center' | 'right';
        size?: number;
        bold?: boolean;
        color?: string;
      } = {},
    ): void => {
      document_
        .font(options.bold === true ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(options.size ?? 7.5)
        .fillColor(options.color ?? MUTED)
        .text(text, x, top, {
          width: options.width ?? mm(40),
          align: options.align ?? 'left',
          lineBreak: false,
        });
    };
    const line = (
      points: readonly (readonly [number, number])[],
      options: { color?: string; width?: number; dash?: number } = {},
    ): void => {
      document_.lineWidth(options.width ?? 0.5).strokeColor(options.color ?? RULE);
      if (options.dash === undefined) document_.undash();
      else document_.dash(options.dash, { space: options.dash * 0.7 });
      for (const [index, [x, top]] of points.entries()) {
        if (index === 0) document_.moveTo(x, top);
        else document_.lineTo(x, top);
      }
      document_.stroke().undash();
    };
    const box = (x: number, top: number, width: number, height: number, color: string): void => {
      if (width > 0 && height > 0) document_.rect(x, top, width, height).fill(color);
    };

    const heading = (text: string, options: { size?: number; color?: string } = {}): void => {
      const size = options.size ?? 12;
      keep(mm(22));
      document_
        .font(headingFont)
        .fontSize(size)
        .fillColor(options.color ?? ACCENT)
        .text(text, LEFT, y, { width: WIDTH });
      y = document_.y + size * 0.4;
    };
    const chapter = (text: string): void => {
      startPage();
      heading(text.toUpperCase(), { size: 16, color: INK });
    };
    const paragraph = (
      text: string,
      options: { lead?: string; indent?: number; size?: number; color?: string; gap?: number } = {},
    ): void => {
      const x = LEFT + (options.indent ?? 0);
      const width = RIGHT - x;
      const size = options.size ?? 10;
      document_.font('Helvetica-Bold').fontSize(size);
      keep(document_.heightOfString(`${options.lead ?? ''} ${text}`, { width, lineGap: 2 }));
      document_.fillColor(options.color ?? INK);
      if (options.lead === undefined) {
        document_.font('Helvetica').text(text, x, y, { width, lineGap: 2 });
      } else {
        document_.text(`${options.lead} `, x, y, { width, continued: true, lineGap: 2 });
        document_.font('Helvetica').text(text, { lineGap: 2 });
      }
      y = document_.y + (options.gap ?? mm(3));
    };
    const bullet = (lead: string, text: string): void => {
      document_.font('Helvetica').fontSize(10);
      keep(document_.heightOfString(`${lead} ${text}`, { width: WIDTH - mm(6), lineGap: 2 }) + 2);
      document_.circle(LEFT + mm(2), y + 5, 1.4).fill(ACCENT);
      paragraph(text, { lead, indent: mm(6), gap: mm(2) });
    };
    const caption = (text: string): void => paragraph(text, { size: 8, color: MUTED, gap: mm(5) });

    const table = (
      columns: readonly Column[],
      rows: readonly (readonly string[])[],
      options: { totalRow?: readonly string[]; gap?: number } = {},
    ): void => {
      const padding = 4;
      const rowHeight = (cells: readonly string[], font: string): number => {
        document_.font(font).fontSize(8.5);
        const heights = cells.map((cell, index) =>
          document_.heightOfString(cell, { width: (columns[index]?.width ?? 0) - 2 * padding }),
        );
        return Math.max(...heights) + 2 * padding;
      };
      const draw = (
        cells: readonly string[],
        style: { font: string; color: string; fill?: string },
      ): void => {
        const height = rowHeight(cells, style.font);
        if (style.fill !== undefined) box(LEFT, y, WIDTH, height, style.fill);
        let x = LEFT;
        for (const [index, column] of columns.entries()) {
          document_
            .font(style.font)
            .fontSize(8.5)
            .fillColor(style.color)
            .text(cells[index] ?? '', x + padding, y + padding, {
              width: column.width - 2 * padding,
              align: column.align ?? 'left',
            });
          x += column.width;
        }
        y += height;
        line([
          [LEFT, y],
          [RIGHT, y],
        ]);
      };
      const drawHeader = (): void =>
        draw(
          columns.map((column) => column.label),
          { font: 'Helvetica-Bold', color: '#FFFFFF', fill: ACCENT },
        );

      keep(mm(24));
      drawHeader();
      for (const row of rows) {
        if (y + rowHeight(row, 'Helvetica') > BOTTOM) {
          startPage();
          drawHeader();
        }
        draw(row, { font: 'Helvetica', color: INK });
      }
      if (options.totalRow !== undefined) {
        draw(options.totalRow, { font: 'Helvetica-Bold', color: INK, fill: SOFT });
      }
      y += options.gap ?? mm(4);
    };

    const { totals, outlook, points } = report;
    const measured = report.regions.filter((region) => region.forecast > 0);
    // ── Title page ───────────────────────────────────────────────────────────
    y = mm(42);
    heading('ANMELDESTAND NACH REGIONEN', { size: 24, color: INK });
    paragraph(`Wochenbericht conveniat27 · Stand ${formatDate(report.generatedAt)}`, {
      color: ACCENT,
      gap: mm(7),
    });

    const tiles = [
      { value: formatNumber(report.total), text: 'Anmeldungen im System' },
      { value: formatGrowth(report.newThisWeek), text: 'in der letzten Woche' },
      {
        value: formatShare(totals.registered, totals.forecast),
        text: `der Prognose vom März 2026 (${formatNumber(totals.forecast)})`,
      },
      ...(outlook === undefined
        ? []
        : [
            {
              value: `~${formatNumber(roundTo(outlook.realistic, 100))}`,
              text: 'realistisch bis Anmeldeschluss',
            },
          ]),
    ];
    const tileGap = mm(2);
    const tileWidth = (WIDTH - tileGap * (tiles.length - 1)) / tiles.length;
    for (const [index, tile] of tiles.entries()) {
      const x = LEFT + index * (tileWidth + tileGap);
      box(x, y, tileWidth, mm(24), SOFT);
      document_
        .font(headingFont)
        .fontSize(20)
        .fillColor(ACCENT)
        .text(tile.value, x + 8, y + 10, { width: tileWidth - 16, lineBreak: false });
      document_
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(INK)
        .text(tile.text, x + 8, y + 38, { width: tileWidth - 16 });
    }
    y += mm(34);

    heading('Das Wichtigste in Kürze', { size: 14 });
    const weekly = points.map((point, index) =>
      index === 0 ? undefined : point.total - (points[index - 1]?.total ?? 0),
    );
    const lastWeeks = weekly.filter((value) => value !== undefined);
    const recent = lastWeeks.slice(-2);
    const before = lastWeeks.slice(-6, -2);
    bullet(
      'Tempo.',
      `${
        recent.length === 2
          ? `In den letzten zwei Wochen kamen ${formatNumber(recent[0] ?? 0)} und ${formatNumber(recent[1] ?? 0)} Anmeldungen dazu.`
          : `In der letzten Woche kamen ${countNoun(report.newThisWeek, 'Anmeldung', 'Anmeldungen')} dazu.`
      }${
        before.length === 4
          ? ` In den vier Wochen davor waren es ${formatNumber(Math.min(...before))} bis ${formatNumber(Math.max(...before))} pro Woche.`
          : ''
      }`,
    );
    const leading = measured.filter((region) => region.registered > 0).slice(0, 2);
    const lagging = measured.findLast((region) => region.registered > 0);
    const silent = measured.filter((region) => region.registered === 0);
    if (leading.length > 0) {
      bullet(
        'Regionen.',
        [
          `Gemessen an der Prognose vom März ${leading.length === 1 ? 'hat' : 'haben'} ${join(
            leading.map(
              (region) => `${region.label} (${formatShare(region.registered, region.forecast)})`,
            ),
          )} am meisten Anmeldungen.`,
          lagging === undefined || leading.includes(lagging)
            ? ''
            : `${lagging.label} steht bei ${formatShare(lagging.registered, lagging.forecast)}.`,
          silent.length === 0
            ? ''
            : `Noch keine Anmeldungen gibt es aus: ${join(silent.map((region) => region.label))}.`,
        ]
          .filter((sentence) => sentence !== '')
          .join(' '),
      );
    }
    bullet(
      `${formatNumber(totals.active)} von ${formatNumber(totals.abteilungen)} Abteilungen sind aktiv.`,
      `Sie haben Anmeldungen im System oder die Standortbestimmung ausgefüllt. Bei ${countNoun(totals.idle, 'Abteilung', 'Abteilungen')} mit zusammen rund ${formatNumber(roundTo(totals.idlePersons, 10))} erwarteten Personen ist noch keine Bewegung sichtbar.`,
    );
    if (outlook !== undefined) {
      bullet(
        'Ausblick.',
        `Bis zum ${formatLongDate(REGISTRATION_DEADLINE)} sind realistisch rund ${formatNumber(roundTo(outlook.realistic, 100))} Anmeldungen zu erwarten, in einer Bandbreite von ${formatNumber(roundTo(outlook.cautious, 100))} bis ${formatNumber(roundTo(outlook.optimistic, 100))}.`,
      );
    }
    if (totals.idle > 0) {
      bullet(
        'Die Regionen können viel bewirken.',
        'Am meisten bringt der direkte Kontakt zu den Abteilungen, bei denen sich noch nichts bewegt. Die Listen dazu stehen im Detailteil pro Region.',
      );
    }

    // ── 1 Current state ──────────────────────────────────────────────────────
    chapter('1  Aktueller Stand');
    paragraph(
      `Am ${formatLongDate(report.generatedAt)} waren ${formatNumber(report.total)} Personen für das conveniat27 angemeldet, Teilnehmende und Leitende zusammen.`,
    );

    /** Value axis with gridlines; gives back where a value lies. */
    const valueAxis = (
      frame: { x: number; top: number; width: number; height: number },
      ticks: readonly number[],
      format: (value: number) => string,
    ): ((value: number) => number) => {
      const max = ticks.at(-1) ?? 1;
      const at = (value: number): number => frame.top + frame.height * (1 - value / max);
      for (const tick of ticks) {
        line([
          [frame.x, at(tick)],
          [frame.x + frame.width, at(tick)],
        ]);
        label(format(tick), frame.x - mm(16), at(tick) - 3.5, { width: mm(14), align: 'right' });
      }
      return at;
    };

    {
      const frame = { x: LEFT + mm(16), top: y + mm(6), width: WIDTH - mm(20), height: mm(58) };
      const at = valueAxis(
        frame,
        ticksUpTo(Math.max(...points.map((point) => point.total)) * 1.05),
        formatNumber,
      );
      const slot = frame.width / points.length;
      const xOf = (index: number): number => frame.x + slot * (index + 0.5);
      const labelled = labelledPoints(points.length, 10);
      for (const [index, added] of weekly.entries()) {
        if (added === undefined || added <= 0) continue;
        const top = at(added);
        box(xOf(index) - slot * 0.28, top, slot * 0.56, at(0) - top, MIDDLE);
        if (slot > 24) {
          label(formatGrowth(added), xOf(index) - slot / 2, top - 8, {
            width: slot,
            align: 'center',
            size: 6.5,
          });
        }
      }
      line(
        points.map((point, index) => [xOf(index), at(point.total)] as const),
        { color: ACCENT, width: 1.8 },
      );
      for (const [index, point] of points.entries()) {
        document_.circle(xOf(index), at(point.total), 2).fill(ACCENT);
        const last = index === points.length - 1;
        if (index === 0 || last) {
          label(formatNumber(point.total), xOf(index) - mm(10), at(point.total) - 13, {
            width: mm(20),
            align: 'center',
            size: 8,
            bold: last,
            color: INK,
          });
        }
        if (labelled.has(index)) {
          label(formatDay(point.date), xOf(index) - mm(10), frame.top + frame.height + 5, {
            width: mm(20),
            align: 'center',
          });
        }
      }
      line(
        [
          [frame.x + 8, frame.top + 4],
          [frame.x + 24, frame.top + 4],
        ],
        { color: ACCENT, width: 1.8 },
      );
      label('Anmeldungen total', frame.x + 29, frame.top, { color: INK });
      box(frame.x + 8, frame.top + 13, 16, 6, MIDDLE);
      label('Neu in der Woche', frame.x + 29, frame.top + 12, { color: INK });
      y = frame.top + frame.height + mm(9);
    }
    caption(
      `Abbildung 1: Anmeldungen total und neue Anmeldungen pro Woche, ${formatDay(points[0]?.date ?? report.generatedAt)} bis ${formatDate(report.generatedAt)}.`,
    );

    const { blocked } = report;
    if (blocked > 0) {
      paragraph(
        `${countNoun(blocked, 'Anmeldung ist', 'Anmeldungen sind')} im System noch blockiert, die meisten wegen fehlender Pflichtangaben. Sie zählen in diesem Bericht als Anmeldung, können aber erst verrechnet werden, wenn die Angaben vollständig sind.`,
      );
    }
    if (report.collectedNotEntered > 0) {
      paragraph(
        `Zudem sind Anmeldungen bei den Abteilungen bereits gesammelt, aber noch nicht im System erfasst: Die Höfe, welche die Standortbestimmung ausgefüllt haben, melden zusammen ${formatNumber(report.collectedNotEntered)} mehr, als bei ihnen im System stehen. Damit sind mindestens rund ${formatNumber(roundTo(report.total + report.collectedNotEntered, 10))} Personen angemeldet oder in Arbeit.`,
      );
    }

    // ── 2 Regions ────────────────────────────────────────────────────────────
    chapter('2  Regionen im Vergleich');
    paragraph(
      'Um die Regionen fair zu vergleichen, messen wir die Anmeldungen an der Prognose, welche die Abteilungen bis März 2026 selbst abgegeben haben.',
    );

    /** Horizontal bars, one row per region. */
    const barRows = (
      rows: readonly RegionRow[],
      max: number,
      draw: (region: RegionRow, top: number, height: number, scale: (n: number) => number) => void,
    ): void => {
      const x = LEFT + mm(42);
      const width = RIGHT - x - mm(34);
      const rowHeight = mm(7.5);
      const scale = (value: number): number => (max === 0 ? 0 : (value / max) * width);
      for (const region of rows) {
        label(region.label, LEFT, y + rowHeight / 2 - 4.5, {
          width: mm(40),
          align: 'right',
          size: 8.5,
          color: INK,
        });
        draw(region, y + rowHeight * 0.15, rowHeight * 0.7, scale);
        y += rowHeight;
      }
      line(
        [
          [x, y],
          [x, y - rowHeight * rows.length],
        ],
        { color: MIDDLE },
      );
      y += mm(3);
    };
    const legend = (entries: readonly { text: string; color: string }[]): void => {
      document_.font('Helvetica').fontSize(7.5);
      const gap = 12;
      const items = entries.map((entry) => ({
        ...entry,
        width: 18 + document_.widthOfString(entry.text),
      }));
      const total = items.reduce((sum, item) => sum + item.width + gap, -gap);
      // in line with the bars, unless the entries would run over the margin from there
      let x = Math.min(LEFT + mm(42), RIGHT - total);
      for (const item of items) {
        box(x, y, 14, 7, item.color);
        label(item.text, x + 18, y, { color: INK, width: mm(60) });
        x += item.width + gap;
      }
      y += mm(6);
    };

    legend([
      { text: `Anmeldungen ${formatDate(report.generatedAt)}`, color: ACCENT },
      { text: 'Prognose März 2026', color: MIDDLE },
    ]);
    barRows(
      measured,
      Math.max(...measured.map((region) => Math.max(region.forecast, region.registered)), 1),
      (region, top, height, scale) => {
        const x = LEFT + mm(42);
        box(x, top, scale(region.forecast), height, MIDDLE);
        box(x, top, scale(region.registered), height, ACCENT);
        label(
          `${formatNumber(region.registered)} von ${formatNumber(region.forecast)} · ${formatShare(region.registered, region.forecast)}`,
          x + scale(Math.max(region.forecast, region.registered)) + 5,
          top + height / 2 - 4,
          { size: 8, color: INK },
        );
      },
    );
    caption('Abbildung 2: Anmeldungen im Verhältnis zur Prognose vom März 2026, nach Region.');

    const hasDeclined = totals.declined > 0;
    const numeric = (text: string, width: number): Column => ({
      label: text,
      width: mm(width),
      align: 'right',
    });
    const regionCells = (
      name: string,
      row: Pick<
        RegionRow,
        'abteilungen' | 'active' | 'idle' | 'forecast' | 'registered' | 'growth'
      >,
    ): string[] => [
      name,
      formatNumber(row.abteilungen),
      formatNumber(row.active),
      formatNumber(row.idle),
      formatNumber(row.forecast),
      formatNumber(row.registered),
      formatShare(row.registered, row.forecast),
      formatGrowth(row.growth),
    ];
    table(
      [
        { label: 'Region', width: mm(46) },
        numeric('Abt.', 14),
        numeric('davon aktiv', 16),
        numeric('ohne Bewegung', 22),
        numeric('Prognose März', 20),
        numeric('Anmel- dungen', 18),
        numeric('Anteil', 15),
        numeric('Zuwachs 4 Wo.', 19),
      ],
      report.regions.map((region) => regionCells(region.label, region)),
      { totalRow: regionCells('Total', totals), gap: mm(2) },
    );
    caption(
      `Ein Hof aus mehreren Regionen zählt in jeder davon und im Total einmal. Abt.: Abteilungen gemäss Prognose. Aktiv: Abteilung mit Anmeldungen im System oder mit ausgefüllter Standortbestimmung.${
        hasDeclined
          ? ` ${countNoun(totals.declined, 'Abteilung hat', 'Abteilungen haben')} null Personen gemeldet und ${totals.declined === 1 ? 'zählt' : 'zählen'} weder als aktiv noch als ohne Bewegung.`
          : ''
      }`,
    );

    // Small multiples, three per row, all on one scale.
    const multiples = measured.filter((region) => region.registered > 0);
    if (multiples.length > 0) {
      const perRow = 3;
      const cellHeight = mm(38);
      keep(mm(20) + Math.ceil(multiples.length / perRow) * (cellHeight + mm(9)));
      heading('Entwicklung pro Region', { size: 14 });
      const shares = multiples.flatMap((region) =>
        region.series.map((value) => (value / region.forecast) * 100),
      );
      const ticks = ticksUpTo(Math.max(...shares) * 1.1);
      const cellWidth = WIDTH / perRow;
      const top = y;
      for (const [index, region] of multiples.entries()) {
        const frame = {
          x: LEFT + (index % perRow) * cellWidth + mm(14),
          top: top + Math.floor(index / perRow) * (cellHeight + mm(9)) + mm(7),
          width: cellWidth - mm(18),
          height: cellHeight - mm(10),
        };
        label(region.label, frame.x, frame.top - mm(6), { bold: true, size: 8.5, color: INK });
        const at = valueAxis(frame, ticks, (value) => `${String(value)} %`);
        const line_ = region.series.map(
          (value, point) =>
            [
              frame.x +
                (region.series.length === 1
                  ? frame.width
                  : (frame.width * point) / (region.series.length - 1)),
              at((value / region.forecast) * 100),
            ] as const,
        );
        document_.moveTo(frame.x, at(0));
        for (const [x, pointTop] of line_) document_.lineTo(x, pointTop);
        document_.lineTo(frame.x + frame.width, at(0)).fill(SOFT);
        line(line_, { color: ACCENT, width: 1.6 });
        const last = line_.at(-1);
        if (last !== undefined) {
          label(formatShare(region.registered, region.forecast), last[0] - mm(20), last[1] - 11, {
            width: mm(20),
            align: 'right',
            size: 8,
            bold: true,
            color: INK,
          });
        }
        label(
          formatDay(points[0]?.date ?? report.generatedAt),
          frame.x - mm(5),
          frame.top + frame.height + 4,
          { width: mm(10), align: 'center', size: 7 },
        );
        label(
          formatDay(report.generatedAt),
          frame.x + frame.width - mm(5),
          frame.top + frame.height + 4,
          { width: mm(10), align: 'center', size: 7 },
        );
      }
      y = top + Math.ceil(multiples.length / perRow) * (cellHeight + mm(9)) + mm(1);
      caption(
        `Abbildung 3: Anmeldungen in Prozent der Prognose vom März 2026, wöchentlich. Alle Diagramme haben dieselbe Skala.${
          silent.length > 0
            ? ` Ohne Anmeldungen und nicht dargestellt: ${join(silent.map((region) => region.label))}.`
            : ''
        }`,
      );
    }

    const withAbteilungen = report.regions.filter((region) => region.abteilungen > 0);
    keep(mm(30) + withAbteilungen.length * mm(7.5));
    heading('Abteilungen in Bewegung', { size: 14 });
    legend([
      { text: 'Aktiv (Anmeldung oder Standortbestimmung)', color: ACCENT },
      { text: 'Noch keine Bewegung', color: MIDDLE },
      ...(hasDeclined ? [{ text: 'Null Personen gemeldet', color: SOFT }] : []),
    ]);
    barRows(
      withAbteilungen,
      Math.max(...withAbteilungen.map((region) => region.abteilungen), 1),
      (region, top, height, scale) => {
        let x = LEFT + mm(42);
        for (const [value, fill, color] of [
          [region.active, ACCENT, '#FFFFFF'],
          [region.idle, MIDDLE, INK],
          [region.declined, SOFT, INK],
        ] as const) {
          if (value === 0) continue;
          box(x, top, scale(value) - 1, height, fill);
          label(String(value), x, top + height / 2 - 4, {
            width: scale(value),
            align: 'center',
            size: 8,
            bold: true,
            color,
          });
          x += scale(value);
        }
      },
    );
    caption('Abbildung 4: Abteilungen nach Status, pro Region, gemäss Prognose vom März 2026.');

    // ── 3 Outlook ────────────────────────────────────────────────────────────
    if (outlook !== undefined) {
      chapter('3  Ausblick bis Anmeldeschluss');
      const weeks = Math.round(outlook.weeksLeft);
      paragraph(
        `Bis zum ${formatLongDate(REGISTRATION_DEADLINE)} ${weeks === 1 ? 'bleibt rund eine Woche' : `bleiben rund ${formatNumber(weeks)} Wochen`}${report.generatedAt < HOLIDAYS.from ? ', davon etwa zwei Wochen Weihnachtsferien' : ''}. Erfahrungsgemäss kommt ein grosser Teil der Anmeldungen in den letzten Wochen vor dem Anmeldeschluss.`,
      );

      const frame = { x: LEFT + mm(16), top: y + mm(4), width: WIDTH - mm(44), height: mm(62) };
      const from = (points[0]?.date ?? report.generatedAt).getTime();
      const until = REGISTRATION_DEADLINE.getTime();
      const xOf = (time: number): number =>
        frame.x + (frame.width * (time - from)) / Math.max(1, until - from);
      const clipped = (date: Date): number => xOf(Math.max(from, date.getTime()));
      box(
        clipped(HOLIDAYS.from),
        frame.top,
        clipped(HOLIDAYS.to) - clipped(HOLIDAYS.from),
        frame.height,
        SOFT,
      );
      const at = valueAxis(
        frame,
        ticksUpTo(Math.max(outlook.optimistic, report.total)),
        formatNumber,
      );
      label('Ferien', clipped(HOLIDAYS.from), frame.top + frame.height - 11, {
        width: clipped(HOLIDAYS.to) - clipped(HOLIDAYS.from),
        align: 'center',
        size: 7,
      });
      const marks = 8;
      for (let mark = 0; mark <= marks; mark++) {
        const time = from + ((until - from) * mark) / marks;
        label(formatDay(new Date(time)), xOf(time) - mm(8), frame.top + frame.height + 5, {
          width: mm(16),
          align: 'center',
          size: 7,
        });
      }

      const open = openTimeBetween(report.generatedAt, REGISTRATION_DEADLINE);
      const steps = 40;
      const scenario = (target: number, spurt: number): (readonly [number, number])[] =>
        Array.from({ length: steps + 1 }, (_, step) => {
          const time =
            report.generatedAt.getTime() + ((until - report.generatedAt.getTime()) * step) / steps;
          const done = open === 0 ? 1 : openTimeBetween(report.generatedAt, new Date(time)) / open;
          return [xOf(time), at(report.total + (target - report.total) * done ** spurt)] as const;
        });
      const scenarios = [
        { name: 'Optimistisch', target: outlook.optimistic, spurt: 1.5, color: '#8B9A90', dash: 4 },
        { name: 'Realistisch', target: outlook.realistic, spurt: 1.5, color: ACCENT, dash: 4 },
        { name: 'Vorsichtig', target: outlook.cautious, spurt: 1, color: '#8B9A90', dash: 2 },
      ];
      let labelTop = Number.NEGATIVE_INFINITY;
      for (const { name, target, spurt, color, dash } of scenarios) {
        line(scenario(target, spurt), { color, width: 1.5, dash });
        // scenarios that end close together keep their labels apart
        labelTop = Math.max(at(target) - 9, labelTop + 20);
        const bold = name === 'Realistisch';
        label(name, frame.x + frame.width + 5, labelTop, { size: 8, bold, color: INK });
        label(`~${formatNumber(roundTo(target, 100))}`, frame.x + frame.width + 5, labelTop + 9, {
          size: 8,
          bold,
          color: INK,
        });
      }
      line(
        points.map((point) => [xOf(point.date.getTime()), at(point.total)] as const),
        { color: ACCENT, width: 1.8 },
      );
      y = frame.top + frame.height + mm(9);
      caption('Abbildung 5: Anmeldungen bisher und drei Szenarien bis zum Anmeldeschluss.');

      const total = (value: number): string => `ca. ${formatNumber(roundTo(value, 100))}`;
      table(
        [
          { label: 'Szenario', width: mm(30) },
          { label: 'Annahme', width: mm(108) },
          numeric('Total Ende Januar', 32),
        ],
        [
          [
            'Vorsichtig',
            `Das heutige Tempo von rund ${formatNumber(roundTo(outlook.pacePerWeek, 10))} Anmeldungen pro Woche (Schnitt der letzten zwei Wochen) hält, ohne Schlussspurt`,
            total(outlook.cautious),
          ],
          [
            'Realistisch',
            `Die Höfe erreichen ihre eigenen Schätzungen aus der Standortbestimmung, die übrigen aktiven Höfe im Schnitt gleich viel (${formatShare(outlook.expectationShare, 1)} ihrer Prognose), von den Abteilungen ohne Bewegung kommt ein Drittel`,
            total(outlook.realistic),
          ],
          [
            'Optimistisch',
            `Alle Abteilungen erreichen rund ${formatShare(outlook.expectationShare, 1)} ihrer Prognose vom März, so viel, wie die antwortenden Höfe selbst erwarten`,
            total(outlook.optimistic),
          ],
        ],
      );

      heading('Erwartung pro Region (realistisches Szenario)', { size: 14 });
      paragraph(
        'Die Erwartung pro Region verbindet die Schätzungen aus der Standortbestimmung, den heutigen Stand im System und die Prognose der Abteilungen. Das Total ist auf das realistische Szenario abgestimmt. Die Werte sind gerundet und eine Schätzung, keine Zielvorgabe.',
      );
      table(
        [
          { label: 'Region', width: mm(50) },
          numeric('Prognose März', 28),
          numeric('Heute', 24),
          numeric('Erwartung Ende Januar', 36),
          numeric('Anteil an Prognose', 32),
        ],
        report.regions.map((region) => [
          region.label,
          formatNumber(region.forecast),
          formatNumber(region.registered),
          formatNumber(roundTo(region.expected, 10)),
          formatShare(region.expected, region.forecast),
        ]),
        {
          totalRow: [
            'Total',
            formatNumber(totals.forecast),
            formatNumber(totals.registered),
            formatNumber(roundTo(totals.expected, 100)),
            formatShare(totals.expected, totals.forecast),
          ],
        },
      );
    }

    // ── 4 Survey ─────────────────────────────────────────────────────────────
    const numberOf = (chapterNumber: number): string =>
      String(outlook === undefined ? chapterNumber - 1 : chapterNumber);
    chapter(`${numberOf(4)}  Rückmeldungen aus den Abteilungen`);
    paragraph(
      `In der Standortbestimmung im Hof-Dashboard ${report.surveyedHoefe === 1 ? 'hat' : 'haben'} bisher ${formatNumber(report.surveyedHoefe)} von ${countNoun(report.hofCount, 'Hof', 'Höfen')} geantwortet. Gezählt wird die neueste Antwort jedes Hofs.`,
    );
    const answerTable = (
      title: string,
      header: string,
      answers: ReadonlyMap<string, number>,
      labels: Record<string, string>,
    ): void => {
      if (answers.size === 0) return;
      heading(title);
      table(
        [{ label: header, width: mm(140) }, numeric('Höfe', 30)],
        [...answers.entries()]
          .toSorted(([, a], [, b]) => b - a)
          .map(([value, count]) => [labels[value] ?? value, formatNumber(count)]),
      );
    };
    answerTable('Stand der Anmeldung', 'Stand', report.progress, PROGRESS_LABELS);
    answerTable('Information der Eltern', 'Eltern informiert', report.parents, PARENTS_LABELS);
    answerTable('Gewünschte Unterstützung', 'Wunsch', report.wishes, WISH_LABELS);

    heading('Was die Regionen tun können', { size: 14 });
    bullet(
      'Abteilungen ohne Bewegung ansprechen:',
      'Ein kurzer Anruf oder eine Nachricht klärt, ob die Abteilung noch kommt, sich einem anderen Hof angeschlossen hat oder Unterstützung braucht.',
    );
    bullet(
      'Auf die Standortbestimmung hinweisen:',
      'Sie steht im Hof-Dashboard im Reiter «Allgemein» und dauert zwei Minuten.',
    );
    bullet(
      'Blockierte Anmeldungen lösen:',
      'Abteilungen daran erinnern, fehlende Pflichtangaben zu ergänzen.',
    );
    bullet(
      'Werbematerial weitergeben:',
      'Elternbrief, Flyer und Präsentation an Elternabende und in Regionalanlässe mitnehmen.',
    );

    // ── 5 Details ────────────────────────────────────────────────────────────
    chapter(`${numberOf(5)}  Details pro Region`);
    paragraph(
      'Die Anmeldungen werden im System pro Hof gezählt. Ein Hof kann mehrere Abteilungen umfassen. Die Zahlen pro Hof beziehen sich deshalb auf alle Abteilungen des Hofs.',
    );
    for (const region of report.regions.toSorted((a, b) => b.forecast - a.forecast)) {
      // the heading, the summary and the first rows stay together
      keep(mm(52));
      heading(region.key === WITHOUT_REGION ? region.label : `Region ${region.label}`, {
        size: 14,
      });
      paragraph(
        region.forecast === 0
          ? `· ${formatGrowth(region.growth)} in den letzten 4 Wochen`
          : `· ${formatShare(region.registered, region.forecast)} der Prognose vom März (${formatNumber(region.forecast)}) · ${formatNumber(region.active)} von ${countNoun(region.abteilungen, 'Abteilung', 'Abteilungen')} aktiv · ${formatGrowth(region.growth)} in den letzten 4 Wochen`,
        { lead: countNoun(region.registered, 'Anmeldung', 'Anmeldungen') },
      );
      const hoefe = region.hoefe.filter((hof) => hof.registered > 0 || hof.surveyed);
      if (hoefe.length > 0) {
        table(
          [
            { label: 'Hof', width: mm(66) },
            numeric('Abt.', 14),
            numeric('Erwartet', 22),
            numeric('Anmel- dungen', 20),
            numeric('Zuwachs 4 Wo.', 20),
            { label: 'Standort- bestimmung', width: mm(28) },
          ],
          hoefe.map((hof) => [
            hof.name,
            hof.abteilungen === 0 ? '–' : formatNumber(hof.abteilungen),
            hof.expected === undefined && hof.abteilungen === 0
              ? '–'
              : formatNumber(hofTarget(hof)),
            formatNumber(hof.registered),
            hof.growth === 0 ? '–' : formatGrowth(hof.growth),
            hof.surveyed ? 'ausgefüllt' : 'offen',
          ]),
        );
      }
      if (region.idleAbteilungen.length > 0) {
        heading('Noch keine Bewegung', { size: 10, color: INK });
        paragraph(
          region.idleAbteilungen
            .map(({ name, persons }) => `${name} (${formatNumber(persons)})`)
            .join(' · '),
          { size: 9, gap: mm(2) },
        );
        caption('In Klammern: erwartete Personen gemäss Prognose vom März 2026.');
      }
      y += mm(3);
    }

    // ── Sources ──────────────────────────────────────────────────────────────
    chapter('Grundlagen und Hinweise');
    bullet(
      'Anmeldungen:',
      'Stand des letzten Cevi.DB-Abgleichs, die Wochenwerte aus dem Verlauf der Anmeldungen. Blockierte Anmeldungen sind enthalten, Abmeldungen ab ihrem Datum nicht mehr. Test-Höfe zählen nicht mit, deshalb kann das Total vom allgemeinen Anmeldestand abweichen.',
    );
    bullet(
      'Prognose März:',
      'Antworten auf die Teilnahmeprognose bis Mitte März 2026, Teilnehmende und Leitende. Von einer Abteilung zählt die neueste Antwort.',
    );
    bullet('Standortbestimmung:', 'Umfrage im Hof-Dashboard, die neueste Antwort jedes Hofs.');
    bullet(
      'Erwartet:',
      'Pro Hof die Schätzung aus seiner Standortbestimmung, ohne sie die Prognose vom März seiner Abteilungen.',
    );
    bullet(
      'Zuordnung:',
      'Die Höfe sind den Regionen im CMS unter «Regionen der Höfe» zugeordnet, die Abteilungen aus der Prognose den Höfen über ihre Namen. Ein Hof aus mehreren Regionen zählt in jeder davon ganz und im Total einmal, darum können die Regionen zusammen mehr ergeben als das Total. Einzelne Zuordnungen können abweichen.',
    );
    bullet(
      'Abteilungen ohne Bewegung:',
      'Abteilungen aus der Prognose, deren Hof keine Anmeldung im System hat und die Standortbestimmung nicht ausgefüllt hat. Abteilungen, die sich einem anderen Hof angeschlossen haben, können hier fälschlich erscheinen.',
    );
    if (outlook !== undefined) {
      bullet(
        'Ausblick:',
        'Drei Szenarien, abgeleitet aus dem wöchentlichen Tempo, den Schätzungen aus der Standortbestimmung und der Prognose vom März. Die Werte sind gerundet und als Grössenordnung zu verstehen.',
      );
    }

    // ── Logo and footer on every page ────────────────────────────────────────
    const pages = document_.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      document_.switchToPage(pages.start + page);
      if (hasLogo) document_.image(logoPath, RIGHT - mm(26), mm(10), { width: mm(26) });
      line([
        [LEFT, mm(280)],
        [RIGHT, mm(280)],
      ]);
      label(
        `Anmeldestand nach Regionen · Stand ${formatDate(report.generatedAt)} · automatisch erstellt`,
        LEFT,
        mm(282),
        { width: mm(140) },
      );
      label(String(page + 1), RIGHT - mm(20), mm(282), { width: mm(20), align: 'right' });
    }

    document_.end();
  });
}
