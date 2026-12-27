'use client';

import { BlockModal } from '@/features/picasso/components/block-modal';
import { CampMapView } from '@/features/picasso/components/camp-map-view';
import { CampSetupPanel } from '@/features/picasso/components/camp-setup-panel';
import { MaterialList } from '@/features/picasso/components/material-list';
import { PicassoGrid } from '@/features/picasso/components/picasso-grid';
import { SummaryDashboard } from '@/features/picasso/components/summary-dashboard';
import {
  createPicassoPlanAction,
  createSamplePicassoPlanAction,
  deletePicassoBlockAction,
  deletePicassoPlanAction,
  savePicassoBlockAction,
  updatePicassoPlanAction,
} from '@/features/picasso/payload-cms/picasso-actions';
import type {
  CampDay,
  LocationCoordinates,
  PicassoBlock,
  PicassoPlan,
} from '@/features/picasso/types';
import { exportPicassoToExcel } from '@/features/picasso/utils/excel-export';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  Map as MapIcon,
  Package,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useMemo, useRef, useState } from 'react';

type ActiveTab = 'grid' | 'map' | 'summary' | 'materials' | 'setup';

interface PicassoPlanerWorkspaceProperties {
  initialPlans: PicassoPlan[];
  adminRoute: string;
}

export const PicassoPlanerWorkspace: React.FC<PicassoPlanerWorkspaceProperties> = ({
  initialPlans,
  adminRoute,
}) => {
  const [plans, setPlans] = useState<PicassoPlan[]>(initialPlans);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialPlans[0]?.id ?? '');
  const [activeTab, setActiveTab] = useState<ActiveTab>('grid');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [editingBlock, setEditingBlock] = useState<PicassoBlock | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDefaultDayId, setModalDefaultDayId] = useState('');
  const [modalDefaultCoordinates, setModalDefaultCoordinates] = useState<
    LocationCoordinates | undefined
  >();

  const fileInputReference = useRef<HTMLInputElement | null>(null);

  const activePlan = useMemo(
    () => plans.find((plan) => plan.id === selectedPlanId) ?? plans[0] ?? null,
    [plans, selectedPlanId],
  );

  const mappedBlockCount = useMemo(
    () =>
      activePlan
        ? activePlan.blocks.filter((block) => Boolean(block.locationCoordinates)).length
        : 0,
    [activePlan],
  );

  const notifySaved = (message: string): void => {
    setErrorMessage(null);
    setStatusMessage(message);
  };

  const replacePlanInState = (updatedPlan: PicassoPlan): void => {
    setPlans((previous) => {
      const exists = previous.some((plan) => plan.id === updatedPlan.id);
      if (exists) {
        return previous.map((plan) => (plan.id === updatedPlan.id ? updatedPlan : plan));
      }
      return [updatedPlan, ...previous];
    });
    setSelectedPlanId(updatedPlan.id);
  };

  const handleCreateSamplePlan = async (): Promise<void> => {
    setSaving(true);
    setErrorMessage(null);
    const result = await createSamplePicassoPlanAction();
    setSaving(false);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    replacePlanInState(result.data);
    notifySaved('Beispielplan «conveniat27 – Ulrichen» in MongoDB angelegt.');
  };

  const handleCreateEmptyPlan = async (): Promise<void> => {
    setSaving(true);
    setErrorMessage(null);
    const result = await createPicassoPlanAction({
      name: `Neuer Picasso-Plan (${plans.length + 1})`,
      location: 'Ulrichen / Obergoms (VS)',
      description: '',
      startHour: 7,
      endHour: 22,
      defaultStaffPerBlock: 4,
      days: [
        { id: `day-${Date.now()}-1`, date: '2027-07-12', label: 'Aufbau Tag 1', phase: 'aufbau' },
        { id: `day-${Date.now()}-2`, date: '2027-07-24', label: 'Lager Tag 1', phase: 'lager' },
        { id: `day-${Date.now()}-3`, date: '2027-08-04', label: 'Abbau Tag 1', phase: 'abbau' },
      ],
      blocks: [],
    });
    setSaving(false);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    replacePlanInState(result.data);
    setActiveTab('setup');
    notifySaved('Neuer Plan in MongoDB erstellt.');
  };

  const handleDeleteActivePlan = async (): Promise<void> => {
    if (!activePlan) return;
    if (
      !globalThis.confirm(
        `Plan «${activePlan.name}» inkl. aller ${activePlan.blocks.length} Blöcke unwiderruflich aus MongoDB löschen?`,
      )
    ) {
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    const result = await deletePicassoPlanAction(activePlan.id);
    setSaving(false);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    const remaining = plans.filter((plan) => plan.id !== activePlan.id);
    setPlans(remaining);
    setSelectedPlanId(remaining[0]?.id ?? '');
    notifySaved('Plan und zugehörige Blöcke gelöscht.');
  };

  const handleSavePlanSettings = async (updated: {
    name: string;
    location: string;
    description: string;
    startHour: number;
    endHour: number;
    defaultStaffPerBlock: number;
    days: CampDay[];
  }): Promise<void> => {
    if (!activePlan) return;
    setSaving(true);
    setErrorMessage(null);
    const result = await updatePicassoPlanAction(activePlan.id, updated);
    setSaving(false);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    replacePlanInState(result.data);
    notifySaved('Plan-Einstellungen & Lagertage in MongoDB gespeichert.');
  };

  const openNewBlockModal = (dayId?: string, coordinates?: LocationCoordinates): void => {
    if (!activePlan) return;
    setEditingBlock(null);
    setModalDefaultDayId(dayId ?? activePlan.days[0]?.id ?? '');
    setModalDefaultCoordinates(coordinates);
    setModalOpen(true);
  };

  const openEditBlockModal = (block: PicassoBlock): void => {
    setEditingBlock(block);
    setModalDefaultDayId(block.dayId);
    setModalDefaultCoordinates(undefined);
    setModalOpen(true);
  };

  const handleSaveBlock = async (
    blockData: Omit<PicassoBlock, 'id'> & { id?: string },
  ): Promise<void> => {
    if (!activePlan) return;
    setSaving(true);
    setErrorMessage(null);
    const matchingDay = activePlan.days.find((day) => day.id === blockData.dayId);

    const result = await savePicassoBlockAction(activePlan.id, {
      ...blockData,
      ...(matchingDay ? { dayDate: matchingDay.date } : {}),
    });
    setSaving(false);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }

    const savedBlock = result.data;
    const exists = activePlan.blocks.some((block) => block.id === savedBlock.id);
    const nextBlocks = exists
      ? activePlan.blocks.map((block) => (block.id === savedBlock.id ? savedBlock : block))
      : [...activePlan.blocks, savedBlock];

    replacePlanInState({ ...activePlan, blocks: nextBlocks });
    setModalOpen(false);
    setEditingBlock(null);
    notifySaved(`Block «${savedBlock.title}» in MongoDB gespeichert.`);
  };

  const handleDeleteBlock = async (blockId: string): Promise<void> => {
    if (!activePlan) return;
    setSaving(true);
    setErrorMessage(null);
    const result = await deletePicassoBlockAction(blockId);
    setSaving(false);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    replacePlanInState({
      ...activePlan,
      blocks: activePlan.blocks.filter((block) => block.id !== blockId),
    });
    setModalOpen(false);
    setEditingBlock(null);
    notifySaved('Block aus MongoDB gelöscht.');
  };

  const handleDuplicateBlock = async (block: PicassoBlock): Promise<void> => {
    await handleSaveBlock({
      dayId: block.dayId,
      title: `${block.title} (Kopie)`,
      description: block.description,
      startTime: block.startTime,
      endTime: block.endTime,
      phase: block.phase,
      category: block.category,
      color: block.color,
      requiredStaff: block.requiredStaff,
      responsiblePerson: block.responsiblePerson,
      location: block.location,
      ...(block.locationCoordinates ? { locationCoordinates: block.locationCoordinates } : {}),
      materials: block.materials,
      status: block.status,
      ...(block.notes === undefined ? {} : { notes: block.notes }),
    });
  };

  const handleMoveBlockToDay = async (block: PicassoBlock, targetDayId: string): Promise<void> => {
    if (!activePlan) return;
    const targetDay = activePlan.days.find((day) => day.id === targetDayId);
    if (!targetDay) return;
    await handleSaveBlock({
      ...block,
      dayId: targetDay.id,
      phase: targetDay.phase,
    });
  };

  const handleExcelExport = async (): Promise<void> => {
    if (!activePlan) return;
    setExporting(true);
    setErrorMessage(null);
    try {
      await exportPicassoToExcel(activePlan);
      notifySaved('Excel-Datei (.xlsx) wurde generiert und heruntergeladen.');
    } catch {
      setErrorMessage('Excel-Export konnte nicht erstellt werden.');
    } finally {
      setExporting(false);
    }
  };

  const handleJsonExport = (): void => {
    if (!activePlan) return;
    const blob = new Blob([JSON.stringify(activePlan, null, 2)], { type: 'application/json' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `${activePlan.name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  };

  const handleJsonImport = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const rawText = await file.text();
      interface ImportedJsonBlock {
        dayId: string;
        title: string;
        description?: string;
        startTime: string;
        endTime: string;
        phase: PicassoBlock['phase'];
        category: PicassoBlock['category'];
        color: string;
        requiredStaff: number;
        responsiblePerson?: string;
        location?: string;
        locationCoordinates?: LocationCoordinates;
        locationCoords?: { lat: number; lng: number };
        materials?: PicassoBlock['materials'];
        status?: PicassoBlock['status'];
        notes?: string;
      }
      interface ImportedJsonPlan {
        name?: string;
        location?: string;
        description?: string;
        startHour?: number;
        endHour?: number;
        defaultStaffPerBlock?: number;
        days?: CampDay[];
        blocks?: ImportedJsonBlock[];
      }

      const parsed = JSON.parse(rawText) as ImportedJsonPlan;
      if (parsed.name === undefined || parsed.name === '' || !Array.isArray(parsed.days)) {
        setErrorMessage('Ungültige JSON-Datei (erwartet Picasso-Plan mit Name und Tagen).');
        return;
      }

      setSaving(true);
      setErrorMessage(null);
      const normalizedBlocks = (parsed.blocks ?? []).map((block) => {
        const coordinates: LocationCoordinates | undefined =
          block.locationCoordinates ??
          (block.locationCoords === undefined
            ? undefined
            : { latitude: block.locationCoords.lat, longitude: block.locationCoords.lng });
        return {
          dayId: block.dayId,
          title: block.title,
          description: block.description ?? '',
          startTime: block.startTime,
          endTime: block.endTime,
          phase: block.phase,
          category: block.category,
          color: block.color,
          requiredStaff: block.requiredStaff,
          responsiblePerson: block.responsiblePerson ?? '',
          location: block.location ?? '',
          ...(coordinates ? { locationCoordinates: coordinates } : {}),
          materials: block.materials ?? [],
          status: block.status ?? 'geplant',
          ...(block.notes !== undefined && block.notes !== '' ? { notes: block.notes } : {}),
        };
      });

      const result = await createPicassoPlanAction({
        name: `${parsed.name} (Import)`,
        location: parsed.location ?? '',
        description: parsed.description ?? '',
        startHour: parsed.startHour ?? 7,
        endHour: parsed.endHour ?? 22,
        defaultStaffPerBlock: parsed.defaultStaffPerBlock ?? 4,
        days: parsed.days,
        blocks: normalizedBlocks,
      });
      setSaving(false);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      replacePlanInState(result.data);
      notifySaved(
        `JSON-Plan «${result.data.name}» mit ${result.data.blocks.length} Blöcken importiert.`,
      );
    } catch {
      setSaving(false);
      setErrorMessage('JSON-Datei konnte nicht gelesen werden.');
    }
  };

  return (
    <div className="space-y-5 pb-12 text-gray-900">
      {/* Hidden JSON import input */}
      <input
        ref={fileInputReference}
        type="file"
        accept="application/json,.json"
        onChange={(event) => void handleJsonImport(event)}
        className="hidden"
      />

      {/* Top Banner */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs">
        <div className="bg-conveniat-green flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-white">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-cevi-red rounded px-2 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase">
                conveniat27
              </span>
              <h1 className="m-0 text-xl font-bold text-white">Picasso-Planer</h1>
            </div>
            <p className="m-0 mt-1 text-xs text-white/85">
              Aufbau-, Lager- &amp; Abbauplanung mit Personalbedarf, Material, Ulrichen-Karte und
              Excel-Export – direkt in Payload CMS / MongoDB gespeichert.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`${adminRoute}/collections/picasso-plans`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white no-underline hover:bg-white/25"
            >
              <Database className="h-3.5 w-3.5" />
              Pläne (Collection)
            </Link>
            <Link
              href={`${adminRoute}/collections/picasso-blocks`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white no-underline hover:bg-white/25"
            >
              <Database className="h-3.5 w-3.5" />
              Blöcke (Collection)
            </Link>
          </div>
        </div>

        {/* Plan switcher & global actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {plans.length > 0 ? (
              <select
                value={activePlan?.id ?? ''}
                onChange={(event) => setSelectedPlanId(event.target.value)}
                className="min-w-[260px] rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-900"
              >
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} ({plan.blocks.length} Blöcke)
                  </option>
                ))}
              </select>
            ) : null}

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCreateEmptyPlan()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 hover:bg-gray-100 disabled:opacity-50"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Neuer Plan
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCreateSamplePlan()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-green-300 bg-green-50 px-3 py-1.5 text-xs font-medium text-green-800 hover:bg-green-100 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Beispielplan (Ulrichen)
            </button>

            {activePlan ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteActivePlan()}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                title="Aktuellen Plan löschen"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {saving ? (
              <span className="text-cevi-blue inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-medium">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Speichert in MongoDB…
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                MongoDB verbunden
              </span>
            )}

            <button
              type="button"
              onClick={() => fileInputReference.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 hover:bg-gray-100"
            >
              <Upload className="h-3.5 w-3.5" />
              JSON Import
            </button>

            {activePlan ? (
              <>
                <button
                  type="button"
                  onClick={handleJsonExport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 hover:bg-gray-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSON
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExcelExport()}
                  className="bg-cevi-red inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {exporting ? 'Exportiert…' : 'Excel (.xlsx)'}
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Status / error feedback */}
        {statusMessage ? (
          <div className="border-b border-green-200 bg-green-50 px-5 py-2 text-xs font-medium text-green-900">
            {statusMessage}
          </div>
        ) : null}
        {errorMessage ? (
          <div className="border-b border-red-200 bg-red-50 px-5 py-2 text-xs font-medium text-red-800">
            {errorMessage}
          </div>
        ) : null}

        {/* Navigation tabs */}
        {activePlan ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'grid', label: 'Picasso-Übersicht', icon: Calendar },
                  { id: 'map', label: `Lagerkarte (${mappedBlockCount})`, icon: MapIcon },
                  { id: 'summary', label: 'Zusammenfassung & Personal', icon: BarChart3 },
                  { id: 'materials', label: 'Materialliste', icon: Package },
                  { id: 'setup', label: 'Lager & Tage', icon: Settings },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-conveniat-green text-white shadow-xs'
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => openNewBlockModal()}
              className="bg-conveniat-green inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white hover:bg-green-700"
            >
              <Plus className="h-4 w-4" />
              Neuer Block
            </button>
          </div>
        ) : null}
      </div>

      {/* Empty state when no plans exist in MongoDB yet */}
      {activePlan ? (
        <>
          {activeTab === 'grid' ? (
            <PicassoGrid
              plan={activePlan}
              onAddBlock={(dayId) => openNewBlockModal(dayId)}
              onEditBlock={openEditBlockModal}
              onMoveBlockToDay={handleMoveBlockToDay}
            />
          ) : null}

          {activeTab === 'map' ? (
            <CampMapView
              plan={activePlan}
              onEditBlock={openEditBlockModal}
              onCreateBlockAtCoordinates={(coordinates) =>
                openNewBlockModal(activePlan.days[0]?.id, coordinates)
              }
            />
          ) : null}

          {activeTab === 'summary' ? <SummaryDashboard plan={activePlan} /> : null}

          {activeTab === 'materials' ? <MaterialList plan={activePlan} /> : null}

          {activeTab === 'setup' ? (
            <CampSetupPanel plan={activePlan} saving={saving} onSavePlan={handleSavePlanSettings} />
          ) : null}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <h2 className="m-0 text-lg font-bold text-gray-900">Noch kein Picasso-Plan in MongoDB</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-gray-600">
            Lege mit einem Klick den vorkonfigurierten Beispielplan für das conveniat27 in Ulrichen
            an, starte mit einem leeren Plan oder importiere eine bestehende JSON-Datei.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCreateSamplePlan()}
              className="bg-conveniat-green inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Beispielplan (Ulrichen) anlegen
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCreateEmptyPlan()}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
            >
              <FolderPlus className="h-4 w-4" />
              Leeren Plan erstellen
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => fileInputReference.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              JSON importieren
            </button>
          </div>
        </div>
      )}

      {/* Block Create/Edit Modal */}
      {modalOpen && activePlan ? (
        <BlockModal
          block={editingBlock}
          days={activePlan.days}
          allBlocks={activePlan.blocks}
          defaultDayId={modalDefaultDayId}
          defaultStaff={activePlan.defaultStaffPerBlock}
          defaultCoordinates={modalDefaultCoordinates}
          saving={saving}
          onSave={handleSaveBlock}
          onDelete={handleDeleteBlock}
          onDuplicate={handleDuplicateBlock}
          onClose={() => {
            setModalOpen(false);
            setEditingBlock(null);
          }}
        />
      ) : null}
    </div>
  );
};
