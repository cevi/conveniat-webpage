'use client';

import { SwisstopoMapPicker } from '@/features/picasso/components/swisstopo-map-picker';
import {
  CATEGORY_META,
  COLOR_SWATCHES,
  COMMON_UNITS,
  PHASE_META,
  STATUS_META,
} from '@/features/picasso/constants';
import type {
  BlockCategory,
  BlockStatus,
  CampDay,
  CampPhase,
  LocationCoordinates,
  MaterialItem,
  PicassoBlock,
} from '@/features/picasso/types';
import { formatDateGerman, parseTimeToMinutes } from '@/features/picasso/utils/time-and-stats';
import { Copy, MapPin, Package, Plus, Save, Trash2, X } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

interface BlockModalProperties {
  block: PicassoBlock | null;
  days: CampDay[];
  allBlocks: PicassoBlock[];
  defaultDayId: string;
  defaultStaff: number;
  defaultCoordinates?: LocationCoordinates | undefined;
  saving: boolean;
  onSave: (block: Omit<PicassoBlock, 'id'> & { id?: string }) => Promise<void>;
  onDelete?: (blockId: string) => Promise<void>;
  onDuplicate?: (block: PicassoBlock) => Promise<void>;
  onClose: () => void;
}

const createId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const BlockModal: React.FC<BlockModalProperties> = ({
  block,
  days,
  allBlocks,
  defaultDayId,
  defaultStaff,
  defaultCoordinates,
  saving,
  onSave,
  onDelete,
  onDuplicate,
  onClose,
}) => {
  const initialDayId = block?.dayId ?? (defaultDayId === '' ? (days[0]?.id ?? '') : defaultDayId);
  const initialDay = days.find((day) => day.id === initialDayId);

  const [dayId, setDayId] = useState(initialDayId);
  const [title, setTitle] = useState(block?.title ?? '');
  const [description, setDescription] = useState(block?.description ?? '');
  const [startTime, setStartTime] = useState(block?.startTime ?? '08:30');
  const [endTime, setEndTime] = useState(block?.endTime ?? '11:30');
  const [phase, setPhase] = useState<CampPhase>(block?.phase ?? initialDay?.phase ?? 'lager');
  const [category, setCategory] = useState<BlockCategory>(block?.category ?? 'bau');
  const [color, setColor] = useState(block?.color ?? '#47564c');
  const [requiredStaff, setRequiredStaff] = useState(block?.requiredStaff ?? defaultStaff);
  const [responsiblePerson, setResponsiblePerson] = useState(block?.responsiblePerson ?? '');
  const [location, setLocation] = useState(block?.location ?? '');
  const [locationCoordinates, setLocationCoordinates] = useState<LocationCoordinates | undefined>(
    block?.locationCoordinates ?? defaultCoordinates,
  );
  const [status, setStatus] = useState<BlockStatus>(block?.status ?? 'geplant');
  const [notes, setNotes] = useState(block?.notes ?? '');
  const [materials, setMaterials] = useState<MaterialItem[]>(block?.materials ?? []);
  const [showMapPicker, setShowMapPicker] = useState(
    Boolean(block?.locationCoordinates ?? defaultCoordinates),
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const [newMaterialName, setNewMaterialName] = useState('');
  const [newMaterialQuantity, setNewMaterialQuantity] = useState(1);
  const [newMaterialUnit, setNewMaterialUnit] = useState('Stk.');

  const otherBlocks = allBlocks.filter((candidate) => candidate.id !== block?.id);

  const handleDayChange = (nextDayId: string): void => {
    setDayId(nextDayId);
    const matchingDay = days.find((day) => day.id === nextDayId);
    if (matchingDay) setPhase(matchingDay.phase);
  };

  const handleCategoryChange = (nextCategory: BlockCategory): void => {
    setCategory(nextCategory);
    if (!block) {
      setColor(CATEGORY_META[nextCategory].defaultColor);
    }
  };

  const handleAddMaterial = (): void => {
    const trimmedName = newMaterialName.trim();
    if (!trimmedName) return;
    setMaterials((previous) => [
      ...previous,
      {
        id: createId(),
        name: trimmedName,
        quantity: Math.max(0, Number(newMaterialQuantity) || 0),
        unit: newMaterialUnit.trim() || 'Stk.',
      },
    ]);
    setNewMaterialName('');
    setNewMaterialQuantity(1);
  };

  const handleRemoveMaterial = (itemId: string): void => {
    setMaterials((previous) => previous.filter((item) => item.id !== itemId));
  };

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (!title.trim()) {
      setValidationError('Bitte gib einen Titel für den Block ein.');
      return;
    }
    if (!dayId) {
      setValidationError('Bitte wähle einen Tag aus.');
      return;
    }
    if (parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) {
      setValidationError('Die Endzeit muss nach der Startzeit liegen.');
      return;
    }
    setValidationError(null);

    await onSave({
      ...(block ? { id: block.id } : {}),
      dayId,
      title: title.trim(),
      description: description.trim(),
      startTime,
      endTime,
      phase,
      category,
      color,
      requiredStaff: Math.max(0, Number(requiredStaff) || 0),
      responsiblePerson: responsiblePerson.trim(),
      location: location.trim(),
      ...(locationCoordinates ? { locationCoordinates } : {}),
      materials,
      status,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
        <div
          className="flex items-center justify-between px-5 py-4 text-white"
          style={{ backgroundColor: color }}
        >
          <div>
            <h2 className="m-0 text-lg font-bold text-white">
              {block ? 'Block bearbeiten' : 'Neuen Picasso-Block erstellen'}
            </h2>
            <p className="m-0 mt-0.5 text-xs text-white/90">
              Wird direkt in der Payload-Collection «picasso-blocks» (MongoDB) gespeichert
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-black/20 p-1.5 text-white hover:bg-black/35"
            aria-label="Schliessen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex-1 space-y-4 overflow-y-auto p-5"
        >
          {validationError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {validationError}
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700">
              Titel / Aktivität *
            </label>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="z.B. Aufbau Grosszelt / Geländespiel / Stromverteilung"
              className="focus:border-conveniat-green w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-gray-700">Tag *</label>
              <select
                value={dayId}
                onChange={(event) => handleDayChange(event.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              >
                {days.map((day) => (
                  <option key={day.id} value={day.id}>
                    {day.label} – {formatDateGerman(day.date)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Von *</label>
              <input
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Bis *</label>
              <input
                type="time"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Phase</label>
              <select
                value={phase}
                onChange={(event) => setPhase(event.target.value as CampPhase)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              >
                {(Object.keys(PHASE_META) as CampPhase[]).map((key) => (
                  <option key={key} value={key}>
                    {PHASE_META[key].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Kategorie</label>
              <select
                value={category}
                onChange={(event) => handleCategoryChange(event.target.value as BlockCategory)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              >
                {(Object.keys(CATEGORY_META) as BlockCategory[]).map((key) => (
                  <option key={key} value={key}>
                    {CATEGORY_META[key].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Status</label>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as BlockStatus)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              >
                {(Object.keys(STATUS_META) as BlockStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {STATUS_META[key].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Personalbedarf (Helfende)
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={requiredStaff}
                onChange={(event) => setRequiredStaff(Number(event.target.value))}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Verantwortliche Person
              </label>
              <input
                type="text"
                value={responsiblePerson}
                onChange={(event) => setResponsiblePerson(event.target.value)}
                placeholder="z.B. Lukas Meier"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Ort / Sektor (Text)
              </label>
              <input
                type="text"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="z.B. Flugplatz Sektor A"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </div>
          </div>

          {/* Swisstopo Map Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-700">
                Standort auf Lagerkarte (Swisstopo Ulrichen)
              </span>
              <button
                type="button"
                onClick={() => setShowMapPicker((current) => !current)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-800 hover:bg-gray-100"
              >
                <MapPin className="text-cevi-red h-3.5 w-3.5" />
                {showMapPicker ? 'Karte einklappen' : 'Punkt auf Karte wählen'}
              </button>
            </div>
            {showMapPicker ? (
              <SwisstopoMapPicker
                value={locationCoordinates}
                onChange={setLocationCoordinates}
                otherBlocks={otherBlocks}
                activeColor={color}
              />
            ) : null}
          </div>

          {/* Color Swatches */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Block-Farbe</label>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => setColor(swatch.hex)}
                  title={swatch.name}
                  className={`h-7 w-7 rounded-full border-2 transition ${
                    color.toLowerCase() === swatch.hex.toLowerCase()
                      ? 'scale-110 border-gray-950 ring-2 ring-gray-300'
                      : 'border-white shadow'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="h-7 w-9 cursor-pointer rounded border border-gray-300 bg-white p-0.5"
                title="Eigene Farbe wählen"
              />
            </div>
          </div>

          {/* Materials */}
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-gray-800">
              <Package className="text-conveniat-green h-4 w-4" />
              <span>Benötigtes Material ({materials.length})</span>
            </div>

            {materials.length > 0 ? (
              <div className="mb-2.5 space-y-1.5">
                {materials.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-medium text-gray-900">
                      {item.quantity} {item.unit} – {item.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveMaterial(item.id)}
                      className="rounded p-1 text-gray-500 hover:bg-red-50 hover:text-red-700"
                      aria-label="Material entfernen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                value={newMaterialName}
                onChange={(event) => setNewMaterialName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleAddMaterial();
                  }
                }}
                placeholder="Material / Werkzeug hinzufügen…"
                className="col-span-6 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900"
              />
              <input
                type="number"
                min={0}
                step="any"
                value={newMaterialQuantity}
                onChange={(event) => setNewMaterialQuantity(Number(event.target.value))}
                className="col-span-2 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900"
              />
              <select
                value={newMaterialUnit}
                onChange={(event) => setNewMaterialUnit(event.target.value)}
                className="col-span-2 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900"
              >
                {COMMON_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddMaterial}
                className="bg-conveniat-green col-span-2 inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-white hover:bg-green-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Dazu
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Beschreibung</label>
              <textarea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Was genau passiert in diesem Block?"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Interne Notizen / Abhängigkeiten
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="z.B. Abhängig von LKW-Lieferung / Schlechtwetter-Variante"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-4">
            <div className="flex items-center gap-2">
              {block && onDelete ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void onDelete(block.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Löschen
                </button>
              ) : null}
              {block && onDuplicate ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void onDuplicate(block)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  <Copy className="h-4 w-4" />
                  Duplizieren
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-conveniat-green inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Speichert…' : 'In MongoDB speichern'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
