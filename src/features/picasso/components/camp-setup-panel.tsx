'use client';

import { PHASE_META } from '@/features/picasso/constants';
import type { CampDay, CampPhase, PicassoPlan } from '@/features/picasso/types';
import { formatDateGerman, generateDateRange } from '@/features/picasso/utils/time-and-stats';
import { CalendarPlus, Plus, Save, Trash2 } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

interface CampSetupPanelProperties {
  plan: PicassoPlan;
  saving: boolean;
  onSavePlan: (updated: {
    name: string;
    location: string;
    description: string;
    startHour: number;
    endHour: number;
    defaultStaffPerBlock: number;
    days: CampDay[];
  }) => Promise<void>;
}

const createDayId = (date: string): string =>
  `day-${date}-${Math.random().toString(36).slice(2, 6)}`;

export const CampSetupPanel: React.FC<CampSetupPanelProperties> = ({
  plan,
  saving,
  onSavePlan,
}) => {
  const [name, setName] = useState(plan.name);
  const [location, setLocation] = useState(plan.location);
  const [description, setDescription] = useState(plan.description);
  const [startHour, setStartHour] = useState(plan.startHour);
  const [endHour, setEndHour] = useState(plan.endHour);
  const [defaultStaffPerBlock, setDefaultStaffPerBlock] = useState(plan.defaultStaffPerBlock);
  const [days, setDays] = useState<CampDay[]>(plan.days);

  const [newDayDate, setNewDayDate] = useState('2027-07-15');
  const [newDayLabel, setNewDayLabel] = useState('');
  const [newDayPhase, setNewDayPhase] = useState<CampPhase>('lager');

  const [rangeStart, setRangeStart] = useState('2027-07-24');
  const [rangeEnd, setRangeEnd] = useState('2027-07-28');
  const [rangePhase, setRangePhase] = useState<CampPhase>('lager');
  const [rangePrefix, setRangePrefix] = useState('Lager Tag');

  const handleAddSingleDay = (): void => {
    if (!newDayDate) return;
    const label = newDayLabel.trim() || `${PHASE_META[newDayPhase].shortLabel} ${days.length + 1}`;
    const nextDays = [
      ...days,
      { id: createDayId(newDayDate), date: newDayDate, label, phase: newDayPhase },
    ].sort((a, b) => a.date.localeCompare(b.date));
    setDays(nextDays);
    setNewDayLabel('');
  };

  const handleGenerateRange = (): void => {
    const dates = generateDateRange(rangeStart, rangeEnd);
    if (dates.length === 0) return;
    const existingDates = new Set(days.map((day) => day.date));
    const added: CampDay[] = [];
    let counter = 1;
    for (const date of dates) {
      if (existingDates.has(date)) {
        counter += 1;
        continue;
      }
      added.push({
        id: createDayId(date),
        date,
        label: `${rangePrefix.trim() || PHASE_META[rangePhase].shortLabel} ${counter}`,
        phase: rangePhase,
      });
      counter += 1;
    }
    const merged = [...days, ...added].sort((a, b) => a.date.localeCompare(b.date));
    setDays(merged);
  };

  const handleDayChange = (
    dayId: string,
    field: 'date' | 'label' | 'phase' | 'notes',
    value: string,
  ): void => {
    setDays((previous) =>
      previous.map((day) => (day.id === dayId ? { ...day, [field]: value } : day)),
    );
  };

  const handleRemoveDay = (dayId: string): void => {
    setDays((previous) => previous.filter((day) => day.id !== dayId));
  };

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (!name.trim()) return;
    const safeStart = Math.max(0, Math.min(22, Number(startHour) || 7));
    const safeEnd = Math.max(safeStart + 1, Math.min(24, Number(endHour) || 22));
    await onSavePlan({
      name: name.trim(),
      location: location.trim(),
      description: description.trim(),
      startHour: safeStart,
      endHour: safeEnd,
      defaultStaffPerBlock: Math.max(0, Number(defaultStaffPerBlock) || 0),
      days,
    });
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6">
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="m-0 text-base font-bold text-gray-900">Plan-Einstellungen</h3>
            <p className="m-0 text-xs text-gray-500">
              Änderungen werden beim Speichern in der Collection «picasso-plans» (MongoDB)
              übernommen.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="bg-conveniat-green inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Speichert…' : 'Plan & Tage speichern'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700">Plan-Name *</label>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700">Lagerort</label>
            <input
              type="text"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-gray-700">Beschreibung</label>
            <textarea
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700">
              Zeitraster Start (Stunde)
            </label>
            <input
              type="number"
              min={0}
              max={22}
              value={startHour}
              onChange={(event) => setStartHour(Number(event.target.value))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700">
              Zeitraster Ende (Stunde)
            </label>
            <input
              type="number"
              min={1}
              max={24}
              value={endHour}
              onChange={(event) => setEndHour(Number(event.target.value))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700">
              Standard-Personal pro Block
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={defaultStaffPerBlock}
              onChange={(event) => setDefaultStaffPerBlock(Number(event.target.value))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </div>
        </div>
      </div>

      {/* Days management */}
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <h3 className="m-0 mb-3 text-base font-bold text-gray-900">
          Konfigurierte Lagertage ({days.length})
        </h3>

        <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <div className="mb-2 text-xs font-semibold text-gray-800">Einzelnen Tag hinzufügen</div>
            <div className="grid grid-cols-12 gap-2">
              <input
                type="date"
                value={newDayDate}
                onChange={(event) => setNewDayDate(event.target.value)}
                className="col-span-4 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900"
              />
              <input
                type="text"
                value={newDayLabel}
                onChange={(event) => setNewDayLabel(event.target.value)}
                placeholder="Bezeichnung (z.B. Aufbau Tag 4)"
                className="col-span-4 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900"
              />
              <select
                value={newDayPhase}
                onChange={(event) => setNewDayPhase(event.target.value as CampPhase)}
                className="col-span-2 rounded-md border border-gray-300 bg-white px-1.5 py-1.5 text-xs text-gray-900"
              >
                <option value="aufbau">Aufbau</option>
                <option value="lager">Lager</option>
                <option value="abbau">Abbau</option>
              </select>
              <button
                type="button"
                onClick={handleAddSingleDay}
                className="bg-conveniat-green col-span-2 inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-white hover:bg-green-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Dazu
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-gray-800">
              <CalendarPlus className="text-conveniat-green h-3.5 w-3.5" />
              <span>Datumsbereich generieren</span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <input
                type="date"
                value={rangeStart}
                onChange={(event) => setRangeStart(event.target.value)}
                className="col-span-3 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900"
              />
              <input
                type="date"
                value={rangeEnd}
                onChange={(event) => setRangeEnd(event.target.value)}
                className="col-span-3 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900"
              />
              <input
                type="text"
                value={rangePrefix}
                onChange={(event) => setRangePrefix(event.target.value)}
                placeholder="Präfix"
                className="col-span-2 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900"
              />
              <select
                value={rangePhase}
                onChange={(event) => setRangePhase(event.target.value as CampPhase)}
                className="col-span-2 rounded-md border border-gray-300 bg-white px-1.5 py-1.5 text-xs text-gray-900"
              >
                <option value="aufbau">Aufbau</option>
                <option value="lager">Lager</option>
                <option value="abbau">Abbau</option>
              </select>
              <button
                type="button"
                onClick={handleGenerateRange}
                className="bg-cevi-blue col-span-2 rounded-md px-2 py-1.5 text-xs font-medium text-white hover:bg-blue-900"
              >
                Erzeugen
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {days.map((day) => {
            const blockCount = plan.blocks.filter((block) => block.dayId === day.id).length;
            return (
              <div
                key={day.id}
                className="grid grid-cols-12 items-center gap-2 rounded-lg border border-gray-200 bg-white p-2.5 text-xs"
              >
                <input
                  type="date"
                  value={day.date}
                  onChange={(event) => handleDayChange(day.id, 'date', event.target.value)}
                  className="col-span-3 rounded border border-gray-300 bg-white px-2 py-1 text-gray-900"
                />
                <input
                  type="text"
                  value={day.label}
                  onChange={(event) => handleDayChange(day.id, 'label', event.target.value)}
                  className="col-span-3 rounded border border-gray-300 bg-white px-2 py-1 font-medium text-gray-900"
                />
                <select
                  value={day.phase}
                  onChange={(event) => handleDayChange(day.id, 'phase', event.target.value)}
                  className="col-span-2 rounded border border-gray-300 bg-white px-2 py-1 text-gray-900"
                >
                  <option value="aufbau">Aufbaulager</option>
                  <option value="lager">Hauptlager</option>
                  <option value="abbau">Abbaulager</option>
                </select>
                <div className="col-span-3 truncate text-[11px] text-gray-500">
                  {formatDateGerman(day.date)} · {blockCount} Blöcke
                </div>
                <div className="col-span-1 text-right">
                  <button
                    type="button"
                    onClick={() => handleRemoveDay(day.id)}
                    className="rounded p-1 text-gray-500 hover:bg-red-50 hover:text-red-700"
                    title="Tag entfernen (Blöcke an diesem Tag werden beim Speichern gelöscht)"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </form>
  );
};
