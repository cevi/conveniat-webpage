'use client';

import { CATEGORY_META, PHASE_META, STATUS_META } from '@/features/picasso/constants';
import type { PicassoPlan } from '@/features/picasso/types';
import {
  computeProjectSummary,
  formatDateGerman,
  formatLv95,
  formatMinutesToTime,
  getBlockDurationHours,
  getContrastTextColor,
  getSwisstopoMapUrl,
  parseTimeToMinutes,
} from '@/features/picasso/utils/time-and-stats';
import ExcelJS from 'exceljs';

const toArgb = (hex: string): string => `FF${hex.replace('#', '').toUpperCase()}`;

const sanitizeFilename = (name: string): string =>
  name
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/(^-|-$)/g, '') || 'picasso-plan';

export const exportPicassoToExcel = async (plan: PicassoPlan): Promise<void> => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'conveniat27 Picasso-Planer';
  workbook.created = new Date();

  const summary = computeProjectSummary(plan);

  // =========================================================================
  // SHEET 1: Picasso-Übersicht (Time grid x Days)
  // =========================================================================
  const gridSheet = workbook.addWorksheet('Picasso-Übersicht', {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }],
  });

  const totalColumns = Math.max(2, plan.days.length + 1);
  gridSheet.mergeCells(1, 1, 1, totalColumns);
  const titleCell = gridSheet.getCell(1, 1);
  titleCell.value = `PICASSO – ${plan.name}`;
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#47564c') } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  gridSheet.getRow(1).height = 28;

  gridSheet.mergeCells(2, 1, 2, totalColumns);
  const subtitleCell = gridSheet.getCell(2, 1);
  subtitleCell.value = `${plan.location ? `Ort: ${plan.location}  |  ` : ''}Tage: ${summary.totalDays} (Aufbau: ${summary.aufbauDays}, Lager: ${summary.lagerDays}, Abbau: ${summary.abbauDays})  |  Blöcke: ${summary.totalBlocks}  |  Peak-Personal: ${summary.overallPeakStaff} Pers.  |  Total: ${summary.totalPersonHours.toFixed(1)} Pers.-Std.`;
  subtitleCell.font = {
    name: 'Calibri',
    size: 10,
    italic: true,
    color: { argb: toArgb('#333c36') },
  };
  subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#e1e6e2') } };
  subtitleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  gridSheet.getRow(2).height = 20;

  gridSheet.getColumn(1).width = 11;
  const timeHeader = gridSheet.getCell(3, 1);
  timeHeader.value = 'Zeit';
  timeHeader.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  timeHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#333c36') } };
  timeHeader.alignment = { vertical: 'middle', horizontal: 'center' };
  gridSheet.mergeCells(3, 1, 4, 1);

  for (const [dayIndex, day] of plan.days.entries()) {
    const columnIndex = dayIndex + 2;
    gridSheet.getColumn(columnIndex).width = 28;

    const phaseMeta = PHASE_META[day.phase];
    const phaseCell = gridSheet.getCell(3, columnIndex);
    phaseCell.value = phaseMeta.label.toUpperCase();
    phaseCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    phaseCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: toArgb(phaseMeta.headerBg) },
    };
    phaseCell.alignment = { vertical: 'middle', horizontal: 'center' };

    const dayHeaderCell = gridSheet.getCell(4, columnIndex);
    dayHeaderCell.value = `${day.label}\n${formatDateGerman(day.date)}`;
    dayHeaderCell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: toArgb('#171c19') },
    };
    dayHeaderCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: toArgb(phaseMeta.badgeBg) },
    };
    dayHeaderCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  }
  gridSheet.getRow(3).height = 18;
  gridSheet.getRow(4).height = 32;

  const slotStep = 30;
  const startMinutes = plan.startHour * 60;
  const endMinutes = plan.endHour * 60;
  const slotCount = Math.max(1, Math.ceil((endMinutes - startMinutes) / slotStep));

  for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
    const rowNumber = 5 + slotIndex;
    const slotStart = startMinutes + slotIndex * slotStep;
    const slotEnd = slotStart + slotStep;
    const row = gridSheet.getRow(rowNumber);
    row.height = 24;

    const timeCell = row.getCell(1);
    timeCell.value = `${formatMinutesToTime(slotStart)}–${formatMinutesToTime(slotEnd)}`;
    timeCell.font = { name: 'Calibri', size: 9, color: { argb: toArgb('#4c4d52') } };
    timeCell.alignment = { vertical: 'middle', horizontal: 'center' };
    timeCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: toArgb(slotIndex % 2 === 0 ? '#f5f5f6' : '#ffffff') },
    };
    timeCell.border = {
      top: { style: 'thin', color: { argb: toArgb('#cfd0d2') } },
      right: { style: 'thin', color: { argb: toArgb('#cfd0d2') } },
      bottom: { style: 'thin', color: { argb: toArgb('#e6e6e7') } },
    };

    for (const [dayIndex, day] of plan.days.entries()) {
      const columnIndex = dayIndex + 2;
      const cell = row.getCell(columnIndex);
      const matchingBlocks = plan.blocks
        .filter((block) => {
          if (block.dayId !== day.id) return false;
          const blockStart = parseTimeToMinutes(block.startTime);
          const blockEnd = parseTimeToMinutes(block.endTime);
          return blockStart < slotEnd && blockEnd > slotStart;
        })
        .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime));

      if (matchingBlocks.length === 0) {
        cell.border = {
          top: { style: 'hair', color: { argb: toArgb('#e6e6e7') } },
          right: { style: 'thin', color: { argb: toArgb('#cfd0d2') } },
          bottom: { style: 'hair', color: { argb: toArgb('#e6e6e7') } },
        };
      } else {
        const primaryBlock = matchingBlocks[0];
        if (primaryBlock) {
          const textLines = matchingBlocks.map((block) => {
            const personSuffix = block.responsiblePerson ? ` (${block.responsiblePerson})` : '';
            return `${block.title} · ${block.requiredStaff} Pers.${personSuffix}`;
          });
          cell.value = textLines.join('\n');
          const textColor = getContrastTextColor(primaryBlock.color);
          cell.font = {
            name: 'Calibri',
            size: 9,
            bold: true,
            color: { argb: toArgb(textColor) },
          };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: toArgb(primaryBlock.color) },
          };
          cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFFFFFFF' } },
            right: { style: 'thin', color: { argb: 'FFFFFFFF' } },
            bottom: { style: 'thin', color: { argb: 'FFFFFFFF' } },
          };
        }
      }
    }
  }

  // Footer summary row in grid sheet
  const footerRowIndex = 5 + slotCount;
  const footerRow = gridSheet.getRow(footerRowIndex);
  footerRow.height = 24;
  const footerLabel = footerRow.getCell(1);
  footerLabel.value = 'Peak / Std.';
  footerLabel.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
  footerLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#333c36') } };
  footerLabel.alignment = { vertical: 'middle', horizontal: 'center' };

  for (const [dayIndex, daySummary] of summary.daySummaries.entries()) {
    const cell = footerRow.getCell(dayIndex + 2);
    cell.value = `Peak: ${daySummary.peakStaff} Pers. | ${daySummary.totalPersonHours.toFixed(1)} P-Std.`;
    cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: toArgb('#333c36') } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#e1e6e2') } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  }

  // =========================================================================
  // SHEET 2: Detailprogramm (incl. LV95 Swisstopo links)
  // =========================================================================
  const detailSheet = workbook.addWorksheet('Detailprogramm', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  detailSheet.columns = [
    { header: 'Datum', key: 'date', width: 15 },
    { header: 'Tag', key: 'dayLabel', width: 18 },
    { header: 'Phase', key: 'phase', width: 14 },
    { header: 'Von', key: 'startTime', width: 9 },
    { header: 'Bis', key: 'endTime', width: 9 },
    { header: 'Dauer (h)', key: 'duration', width: 10 },
    { header: 'Titel / Aktivität', key: 'title', width: 32 },
    { header: 'Kategorie', key: 'category', width: 22 },
    { header: 'Personal', key: 'staff', width: 10 },
    { header: 'Pers.-Std.', key: 'personHours', width: 12 },
    { header: 'Verantwortlich', key: 'responsible', width: 20 },
    { header: 'Ort / Sektor', key: 'location', width: 24 },
    { header: 'Koordinaten (LV95)', key: 'coordinates', width: 24 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'Material', key: 'material', width: 34 },
    { header: 'Beschreibung / Notizen', key: 'description', width: 36 },
  ];

  const detailHeader = detailSheet.getRow(1);
  detailHeader.height = 24;
  detailHeader.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#47564c') } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  const dayMap = new Map(plan.days.map((day) => [day.id, day]));
  const sortedBlocks = [...plan.blocks].sort((first, second) => {
    const firstDate = dayMap.get(first.dayId)?.date ?? '';
    const secondDate = dayMap.get(second.dayId)?.date ?? '';
    if (firstDate !== secondDate) return firstDate.localeCompare(secondDate);
    return parseTimeToMinutes(first.startTime) - parseTimeToMinutes(second.startTime);
  });

  for (const block of sortedBlocks) {
    const day = dayMap.get(block.dayId);
    const duration = getBlockDurationHours(block);
    const materialsText = block.materials
      .map((item) => `${item.quantity} ${item.unit} ${item.name}`)
      .join('; ');
    const combinedNotes = [block.description, block.notes].filter(Boolean).join(' — ');

    const row = detailSheet.addRow({
      date: day ? formatDateGerman(day.date) : '',
      dayLabel: day?.label ?? '',
      phase: PHASE_META[block.phase].label,
      startTime: block.startTime,
      endTime: block.endTime,
      duration: Number(duration.toFixed(2)),
      title: block.title,
      category: CATEGORY_META[block.category].label,
      staff: block.requiredStaff,
      personHours: Number((duration * block.requiredStaff).toFixed(2)),
      responsible: block.responsiblePerson || '–',
      location: block.location || '–',
      coordinates: block.locationCoordinates ? formatLv95(block.locationCoordinates) : '–',
      status: STATUS_META[block.status].label,
      material: materialsText || '–',
      description: combinedNotes || '–',
    });

    row.alignment = { vertical: 'top', wrapText: true };
    if (block.locationCoordinates) {
      const coordinateCell = row.getCell('coordinates');
      coordinateCell.value = {
        text: formatLv95(block.locationCoordinates),
        hyperlink: getSwisstopoMapUrl(block.locationCoordinates),
      };
      coordinateCell.font = {
        name: 'Calibri',
        size: 10,
        color: { argb: toArgb('#323394') },
        underline: true,
      };
    }
  }

  // =========================================================================
  // SHEET 3: Personal & Tagesübersicht
  // =========================================================================
  const staffSheet = workbook.addWorksheet('Personal & Tagesübersicht', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  staffSheet.columns = [
    { header: 'Datum', key: 'date', width: 16 },
    { header: 'Tag', key: 'dayLabel', width: 20 },
    { header: 'Phase', key: 'phase', width: 15 },
    { header: 'Blöcke', key: 'blocks', width: 10 },
    { header: 'Peak-Personal (gleichzeitig)', key: 'peakStaff', width: 26 },
    { header: 'Summe Einsatz-Slots', key: 'slots', width: 20 },
    { header: 'Block-Stunden', key: 'blockHours', width: 15 },
    { header: 'Personen-Stunden', key: 'personHours', width: 18 },
    { header: 'Verantwortliche Personen', key: 'persons', width: 38 },
  ];

  const staffHeader = staffSheet.getRow(1);
  staffHeader.height = 24;
  staffHeader.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#c41333') } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (const daySummary of summary.daySummaries) {
    staffSheet.addRow({
      date: formatDateGerman(daySummary.day.date),
      dayLabel: daySummary.day.label,
      phase: PHASE_META[daySummary.day.phase].label,
      blocks: daySummary.blockCount,
      peakStaff: daySummary.peakStaff,
      slots: daySummary.totalStaffSlots,
      blockHours: Number(daySummary.totalBlockHours.toFixed(1)),
      personHours: Number(daySummary.totalPersonHours.toFixed(1)),
      persons: daySummary.responsiblePersons.join(', ') || '–',
    });
  }

  const totalStaffRow = staffSheet.addRow({
    date: 'TOTAL / PEAK',
    dayLabel: `${summary.totalDays} Tage`,
    phase: '',
    blocks: summary.totalBlocks,
    peakStaff: summary.overallPeakStaff,
    slots: summary.daySummaries.reduce(
      (accumulator, item) => accumulator + item.totalStaffSlots,
      0,
    ),
    blockHours: Number(summary.totalBlockHours.toFixed(1)),
    personHours: Number(summary.totalPersonHours.toFixed(1)),
    persons: `${summary.uniqueResponsiblePersons.length} Verantwortliche`,
  });
  totalStaffRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: toArgb('#171c19') } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#e1e6e2') } };
  });

  // =========================================================================
  // SHEET 4: Materialliste
  // =========================================================================
  const materialSheet = workbook.addWorksheet('Materialliste', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  materialSheet.columns = [
    { header: 'Material / Artikel', key: 'name', width: 34 },
    { header: 'Gesamtmenge', key: 'quantity', width: 15 },
    { header: 'Einheit', key: 'unit', width: 14 },
    { header: 'Anzahl Einsätze', key: 'count', width: 16 },
    { header: 'Verwendet in Blöcken / Tagen', key: 'usage', width: 52 },
  ];

  const materialHeader = materialSheet.getRow(1);
  materialHeader.height = 24;
  materialHeader.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb('#323394') } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (const item of summary.materialSummaries) {
    const usageText = item.occurrences
      .map(
        (occurrence) =>
          `${occurrence.dayLabel}: ${occurrence.blockTitle} (${occurrence.quantity} ${item.unit})`,
      )
      .join('\n');
    const row = materialSheet.addRow({
      name: item.name,
      quantity: item.totalQuantity,
      unit: item.unit,
      count: item.occurrences.length,
      usage: usageText,
    });
    row.alignment = { vertical: 'top', wrapText: true };
  }

  // Trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `${sanitizeFilename(plan.name)}.xlsx`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
};
