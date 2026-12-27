'use client';

import { CATEGORY_META, PHASE_META, STATUS_META } from '@/features/picasso/constants';
import type { BlockCategory, CampPhase, PicassoBlock, PicassoPlan } from '@/features/picasso/types';
import {
  computeDaySummary,
  formatShortDate,
  getContrastTextColor,
  parseTimeToMinutes,
} from '@/features/picasso/utils/time-and-stats';
import { AlertTriangle, MapPin, Package, Plus, Search, User, Users } from 'lucide-react';
import type React from 'react';
import { useMemo, useState } from 'react';

interface PicassoGridProperties {
  plan: PicassoPlan;
  onAddBlock: (dayId: string) => void;
  onEditBlock: (block: PicassoBlock) => void;
  onMoveBlockToDay: (block: PicassoBlock, targetDayId: string) => Promise<void>;
}

const HOUR_HEIGHT = 64;

interface PositionedBlock {
  block: PicassoBlock;
  columnIndex: number;
  columnCount: number;
}

/** Assigns side-by-side columns to overlapping blocks within a single day. */
const layoutDayBlocks = (blocks: PicassoBlock[]): PositionedBlock[] => {
  const sorted = [...blocks].sort((first, second) => {
    const startDelta = parseTimeToMinutes(first.startTime) - parseTimeToMinutes(second.startTime);
    if (startDelta !== 0) return startDelta;
    return parseTimeToMinutes(second.endTime) - parseTimeToMinutes(first.endTime);
  });

  const clusters: PicassoBlock[][] = [];
  let currentCluster: PicassoBlock[] = [];
  let clusterEnd = -1;

  for (const block of sorted) {
    const start = parseTimeToMinutes(block.startTime);
    const end = parseTimeToMinutes(block.endTime);
    if (currentCluster.length === 0 || start < clusterEnd) {
      currentCluster.push(block);
      if (end > clusterEnd) clusterEnd = end;
    } else {
      clusters.push(currentCluster);
      currentCluster = [block];
      clusterEnd = end;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const positioned: PositionedBlock[] = [];
  for (const cluster of clusters) {
    const columnEnds: number[] = [];
    const assigned: { block: PicassoBlock; columnIndex: number }[] = [];

    for (const block of cluster) {
      const start = parseTimeToMinutes(block.startTime);
      const end = parseTimeToMinutes(block.endTime);
      let placedColumn = columnEnds.findIndex((columnEnd) => columnEnd <= start);
      if (placedColumn === -1) {
        placedColumn = columnEnds.length;
        columnEnds.push(end);
      } else {
        columnEnds[placedColumn] = end;
      }
      assigned.push({ block, columnIndex: placedColumn });
    }

    const totalColumns = Math.max(1, columnEnds.length);
    for (const item of assigned) {
      positioned.push({
        block: item.block,
        columnIndex: item.columnIndex,
        columnCount: totalColumns,
      });
    }
  }
  return positioned;
};

export const PicassoGrid: React.FC<PicassoGridProperties> = ({
  plan,
  onAddBlock,
  onEditBlock,
  onMoveBlockToDay,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<CampPhase | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<BlockCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverDayId, setDragOverDayId] = useState<string | null>(null);

  const visibleDays = useMemo(
    () =>
      phaseFilter === 'all' ? plan.days : plan.days.filter((day) => day.phase === phaseFilter),
    [plan.days, phaseFilter],
  );

  const filteredBlocks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return plan.blocks.filter((block) => {
      if (categoryFilter !== 'all' && block.category !== categoryFilter) return false;
      if (!query) return true;
      return (
        block.title.toLowerCase().includes(query) ||
        block.responsiblePerson.toLowerCase().includes(query) ||
        block.location.toLowerCase().includes(query) ||
        block.description.toLowerCase().includes(query)
      );
    });
  }, [plan.blocks, categoryFilter, searchQuery]);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let hour = plan.startHour; hour < plan.endHour; hour += 1) {
      list.push(hour);
    }
    return list;
  }, [plan.startHour, plan.endHour]);

  const totalGridHeight = Math.max(1, hours.length) * HOUR_HEIGHT;
  const gridStartMinutes = plan.startHour * 60;
  const gridEndMinutes = plan.endHour * 60;

  const handleDropOnDay = (targetDayId: string): void => {
    setDragOverDayId(null);
    if (!draggedBlockId) return;
    const block = plan.blocks.find((candidate) => candidate.id === draggedBlockId);
    setDraggedBlockId(null);
    if (!block || block.dayId === targetDayId) return;
    void onMoveBlockToDay(block, targetDayId);
  };

  return (
    <div className="space-y-4">
      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs font-medium">
            {(['all', 'aufbau', 'lager', 'abbau'] as const).map((phase) => {
              const label = phase === 'all' ? 'Alle Phasen' : PHASE_META[phase].shortLabel;
              const isActive = phaseFilter === phase;
              return (
                <button
                  key={phase}
                  type="button"
                  onClick={() => setPhaseFilter(phase)}
                  className={`rounded-md px-2.5 py-1.5 transition ${
                    isActive
                      ? 'bg-conveniat-green text-white shadow-xs'
                      : 'text-gray-700 hover:bg-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value as BlockCategory | 'all')}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800"
          >
            <option value="all">Alle Kategorien</option>
            {(Object.keys(CATEGORY_META) as BlockCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_META[key].label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Suche Block, Person, Ort…"
            className="w-full rounded-lg border border-gray-300 bg-white py-1.5 pr-3 pl-8 text-xs text-gray-900"
          />
        </div>
      </div>

      {visibleDays.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
          Keine Tage für diesen Filter vorhanden. Wechsle auf «Alle Phasen» oder füge unter «Lager
          &amp; Tage» neue Tage hinzu.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-xs">
          <div
            className="grid min-w-max"
            style={{
              gridTemplateColumns: `68px repeat(${visibleDays.length}, minmax(230px, 1fr))`,
            }}
          >
            {/* Header row */}
            <div className="sticky left-0 z-20 flex items-center justify-center border-r border-b border-gray-200 bg-gray-100 text-xs font-semibold text-gray-700">
              Zeit
            </div>
            {visibleDays.map((day) => {
              const phaseMeta = PHASE_META[day.phase];
              const daySummary = computeDaySummary(day, plan.blocks);
              return (
                <div
                  key={day.id}
                  className="border-r border-b border-gray-200 bg-white last:border-r-0"
                >
                  <div
                    className="flex items-center justify-between px-3 py-1 text-[11px] font-bold tracking-wide text-white uppercase"
                    style={{ backgroundColor: phaseMeta.headerBg }}
                  >
                    <span>{phaseMeta.label}</span>
                    <span>{formatShortDate(day.date)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-gray-900">{day.label}</div>
                      <div className="text-[11px] text-gray-500">
                        Peak: <strong>{daySummary.peakStaff} Pers.</strong> ·{' '}
                        {daySummary.blockCount} Blöcke
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddBlock(day.id)}
                      className="hover:text-conveniat-green inline-flex shrink-0 items-center gap-1 rounded-md border border-gray-300 bg-gray-50 px-2 py-1 text-xs font-medium text-gray-800 hover:bg-green-50"
                      title="Neuen Block an diesem Tag erstellen"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Block
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Time axis column */}
            <div
              className="sticky left-0 z-10 border-r border-gray-200 bg-gray-50"
              style={{ height: `${totalGridHeight}px` }}
            >
              {hours.map((hour) => (
                <div
                  key={hour}
                  className="relative border-b border-gray-200 pr-2 text-right text-[11px] font-medium text-gray-500"
                  style={{ height: `${HOUR_HEIGHT}px` }}
                >
                  <span className="inline-block pt-1">{String(hour).padStart(2, '0')}:00</span>
                </div>
              ))}
            </div>

            {/* Day schedule columns */}
            {visibleDays.map((day) => {
              const dayBlocks = filteredBlocks.filter((block) => block.dayId === day.id);
              const positionedBlocks = layoutDayBlocks(dayBlocks);
              const isDropTarget = dragOverDayId === day.id;

              return (
                <div
                  key={day.id}
                  onDragOver={(event) => {
                    event.preventDefault();
                    if (dragOverDayId !== day.id) setDragOverDayId(day.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverDayId === day.id) setDragOverDayId(null);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    handleDropOnDay(day.id);
                  }}
                  className={`relative border-r border-gray-200 transition-colors last:border-r-0 ${
                    isDropTarget ? 'bg-green-50/70' : 'bg-white'
                  }`}
                  style={{ height: `${totalGridHeight}px` }}
                >
                  {/* Hour background lines */}
                  {hours.map((hour) => (
                    <div
                      key={hour}
                      className="border-b border-gray-100"
                      style={{ height: `${HOUR_HEIGHT}px` }}
                    >
                      <div className="h-1/2 border-b border-dashed border-gray-100" />
                    </div>
                  ))}

                  {/* Positioned blocks */}
                  {positionedBlocks.map(({ block, columnIndex, columnCount }) => {
                    const startMinutes = Math.max(
                      gridStartMinutes,
                      parseTimeToMinutes(block.startTime),
                    );
                    const endMinutes = Math.min(gridEndMinutes, parseTimeToMinutes(block.endTime));
                    if (endMinutes <= startMinutes) return null;

                    const top = ((startMinutes - gridStartMinutes) / 60) * HOUR_HEIGHT;
                    const height = Math.max(
                      36,
                      ((endMinutes - startMinutes) / 60) * HOUR_HEIGHT - 3,
                    );
                    const widthPercent = 100 / columnCount;
                    const leftPercent = columnIndex * widthPercent;
                    const textColor = getContrastTextColor(block.color);
                    const isCompact = height < 68;

                    return (
                      <div
                        key={block.id}
                        draggable
                        onDragStart={() => setDraggedBlockId(block.id)}
                        onDragEnd={() => {
                          setDraggedBlockId(null);
                          setDragOverDayId(null);
                        }}
                        onClick={() => onEditBlock(block)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onEditBlock(block);
                          }
                        }}
                        className="absolute z-10 cursor-pointer overflow-hidden rounded-lg p-2 text-left shadow-sm transition hover:z-20 hover:shadow-md"
                        style={{
                          top: `${top + 1}px`,
                          height: `${height}px`,
                          left: `calc(${leftPercent}% + 3px)`,
                          width: `calc(${widthPercent}% - 6px)`,
                          backgroundColor: block.color,
                          color: textColor,
                        }}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="truncate text-xs leading-tight font-bold">
                            {block.title}
                          </span>
                          {block.status === 'kritisch' ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          ) : null}
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] opacity-90">
                          <span>
                            {block.startTime}–{block.endTime}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-semibold">
                            <Users className="h-3 w-3" />
                            {block.requiredStaff}
                          </span>
                          {block.materials.length > 0 ? (
                            <span className="inline-flex items-center gap-0.5">
                              <Package className="h-3 w-3" />
                              {block.materials.length}
                            </span>
                          ) : null}
                        </div>

                        {isCompact ? null : (
                          <div className="mt-1 space-y-0.5 text-[11px] opacity-90">
                            {block.responsiblePerson ? (
                              <div className="flex items-center gap-1 truncate">
                                <User className="h-3 w-3 shrink-0" />
                                <span className="truncate">{block.responsiblePerson}</span>
                              </div>
                            ) : null}
                            {block.location || block.locationCoordinates ? (
                              <div className="flex items-center gap-1 truncate">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {block.location || 'Kartenpunkt gesetzt'}
                                </span>
                              </div>
                            ) : null}
                            {height >= 105 ? (
                              <div className="pt-0.5">
                                <span className="inline-block rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-medium">
                                  {STATUS_META[block.status].label}
                                </span>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
