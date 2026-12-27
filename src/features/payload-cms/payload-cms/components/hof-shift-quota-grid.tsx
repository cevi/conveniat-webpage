'use client';

import type {
  QuotaGrid,
  QuotaImport,
} from '@/features/payload-cms/payload-cms/endpoints/hof-shift-quota-endpoints';
import type { QuotaDistributionSettings } from '@/features/payload-cms/payload-cms/utils/hof-shift-quota-formula';
import { distributeQuotas } from '@/features/payload-cms/payload-cms/utils/hof-shift-quota-formula';
import type {
  CampDay,
  QuotaChange,
} from '@/features/payload-cms/payload-cms/utils/hof-shift-quotas';
import { moveBetweenTableCells } from '@/features/payload-cms/payload-cms/utils/table-cell-keyboard';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type { ReactSelectOption } from '@payloadcms/ui';
import {
  Banner,
  Button,
  Collapsible,
  FieldLabel,
  ReactSelect,
  TextInput,
  toast,
} from '@payloadcms/ui';
import { Download, RotateCcw, Shuffle, TriangleAlert, Upload } from 'lucide-react';
import type React from 'react';
import { useMemo, useRef, useState } from 'react';

const texts = {
  quotas: { de: 'Kontingente', en: 'Quotas', fr: 'Quotas' },
  keyboardHint: {
    de: 'Mit Pfeiltasten und Enter von Zelle zu Zelle.',
    en: 'Arrow keys and Enter move from cell to cell.',
    fr: 'Les flèches et Entrée passent d’une cellule à l’autre.',
  },
  searchNothing: { de: 'Kein Hof gefunden.', en: 'No Hof found.', fr: 'Aucun Hof trouvé.' },
  search: { de: 'Hof suchen', en: 'Search Hof', fr: 'Chercher un Hof' },
  allQuartiere: { de: 'Alle Quartiere', en: 'All Quartiere', fr: 'Tous les quartiers' },
  hof: { de: 'Hof', en: 'Hof', fr: 'Hof' },
  quartier: { de: 'Quartier', en: 'Quartier', fr: 'Quartier' },
  leaders: { de: 'Leitende', en: 'Leaders', fr: 'Responsables' },
  total: { de: 'Total', en: 'Total', fr: 'Total' },
  share: { de: 'Anteil', en: 'Share', fr: 'Part' },
  shareHint: {
    de: 'Total der Einsätze im Verhältnis zu den Leitenden des Hofs',
    en: 'Total shifts relative to the leaders of the Hof',
    fr: 'Total des services par rapport aux responsables du Hof',
  },
  sumQuotas: { de: 'Summe Kontingente', en: 'Sum of quotas', fr: 'Somme des quotas' },
  places: {
    de: 'Plätze in Schichteinsätzen',
    en: 'Places in shifts',
    fr: 'Places dans les services',
  },
  openPlaces: { de: 'Offene Plätze', en: 'Open places', fr: 'Places non couvertes' },
  openPlacesHint: {
    de: 'Plätze, die kein Kontingent abdeckt. Neu verteilen oder Kontingente erhöhen.',
    en: 'Places no quota covers. Distribute again or raise quotas.',
    fr: 'Places qu’aucun quota ne couvre. Répartir à nouveau ou augmenter les quotas.',
  },
  enrolled: { de: 'Davon angemeldet', en: 'Of which enrolled', fr: 'Dont inscrits' },
  save: { de: 'Speichern', en: 'Save', fr: 'Enregistrer' },
  saved: { de: 'Kontingente gespeichert.', en: 'Quotas saved.', fr: 'Quotas enregistrés.' },
  saveFailed: {
    de: 'Die Kontingente konnten nicht gespeichert werden.',
    en: 'The quotas could not be saved.',
    fr: 'Les quotas n’ont pas pu être enregistrés.',
  },
  export: { de: 'Als Excel exportieren', en: 'Export as Excel', fr: 'Exporter en Excel' },
  import: { de: 'Excel importieren', en: 'Import Excel', fr: 'Importer un Excel' },
  importDone: {
    de: 'Excel eingelesen. Prüfe die markierten Zellen und speichere.',
    en: 'Workbook read. Check the marked cells and save.',
    fr: 'Fichier lu. Vérifie les cellules marquées et enregistre.',
  },
  importFailed: {
    de: 'Das Excel konnte nicht gelesen werden. Es braucht eine Spalte «Hof» und Tage wie in der Vorlage.',
    en: 'The workbook could not be read. It needs a column “Hof” and days as in the export.',
    fr: 'Le fichier n’a pas pu être lu. Il faut une colonne « Hof » et des jours comme dans l’export.',
  },
  unknownHoefe: {
    de: 'Diese Höfe aus dem Excel gibt es nicht:',
    en: 'These Höfe from the workbook do not exist:',
    fr: 'Ces Höfe du fichier n’existent pas :',
  },
  unknownDays: {
    de: 'An diesen Tagen aus dem Excel gibt es keine Schichteinsätze mehr, sie wurden übergangen:',
    en: 'These days from the workbook have no shifts any more and were skipped:',
    fr: 'Ces jours du fichier n’ont plus de services et ont été ignorés :',
  },
  invalidCells: {
    de: 'Diese Zellen sind keine ganzen Zahlen und wurden übergangen:',
    en: 'These cells are not whole numbers and were skipped:',
    fr: 'Ces cellules ne sont pas des nombres entiers et ont été ignorées :',
  },
  noDays: {
    de: 'Es gibt noch keine Schichteinsätze. Die Spalten sind die Tage, an denen es welche gibt.',
    en: 'There are no shifts yet. The columns are the days that have some.',
    fr: 'Il n’y a pas encore de services. Les colonnes sont les jours qui en ont.',
  },
  withoutPlaces: {
    de: 'Diese Schichteinsätze nennen keine Anzahl Helfende und fehlen in den Plätzen:',
    en: 'These shifts name no number of helpers and are missing from the places:',
    fr: 'Ces services n’indiquent pas de nombre de helpers et manquent dans les places :',
  },
  distribution: { de: 'Verteilung', en: 'Distribution', fr: 'Répartition' },
  coverage: { de: 'Abdeckung', en: 'Coverage', fr: 'Couverture' },
  coverageUnit: { de: '% der Plätze', en: '% of the places', fr: '% des places' },
  coverageHint: {
    de: 'Über 100 % plant Reserve für Ausfälle ein.',
    en: 'Above 100 % plans a reserve for no-shows.',
    fr: 'Au-delà de 100 %, prévoit une réserve pour les absences.',
  },
  weighting: { de: 'Grosse Höfe', en: 'Big Höfe', fr: 'Grands Höfe' },
  evenedOut: { de: 'ausgeglichen', en: 'evened out', fr: 'équilibré' },
  proportional: {
    de: 'streng proportional',
    en: 'strictly proportional',
    fr: 'strictement proportionnel',
  },
  weightingHint: {
    de: 'Proportional gibt jeder Hof denselben Anteil seiner Leitenden. Ausgeglichen verlangt von grossen Höfen etwas weniger.',
    en: 'Proportional asks the same share of every Hof’s leaders. Evened out asks a little less of big Höfe.',
    fr: 'Proportionnel demande la même part des responsables de chaque Hof. Équilibré demande un peu moins aux grands Höfe.',
  },
  maxPerDay: { de: 'Höchstens pro Tag', en: 'At most per day', fr: 'Au plus par jour' },
  maxPerDayUnit: {
    de: '% der Leitenden eines Hofs',
    en: '% of a Hof’s leaders',
    fr: '% des responsables d’un Hof',
  },
  maxPerDayHint: {
    de: 'Was ein Hof darüber leisten müsste, übernehmen die anderen.',
    en: 'What a Hof would owe beyond that goes to the others.',
    fr: 'Ce qu’un Hof devrait au-delà revient aux autres.',
  },
  distribute: { de: 'Neu verteilen', en: 'Distribute again', fr: 'Répartir à nouveau' },
  preview: {
    de: 'Vorschau: {cells} Felder ändern sich bei {hoefe} Höfen, von Hand gesetzte Felder bleiben. Erst «Speichern» übernimmt sie, danach sehen die AVPs sie in der App.',
    en: 'Preview: {cells} cells change for {hoefe} Höfe, cells set by hand stay. Only “Save” keeps them, then the AVPs see them in the app.',
    fr: 'Aperçu : {cells} cellules changent pour {hoefe} Höfe, les cellules saisies à la main restent. Seul « Enregistrer » les garde, ensuite les AVP les voient dans l’app.',
  },
  previewNone: {
    de: 'Die Verteilung ergibt dieselben Kontingente wie jetzt.',
    en: 'The distribution gives the same quotas as now.',
    fr: 'La répartition donne les mêmes quotas qu’actuellement.',
  },
  discard: { de: 'Verwerfen', en: 'Discard', fr: 'Annuler' },
  savedValue: {
    de: 'gespeichert: {value}',
    en: 'saved: {value}',
    fr: 'enregistré : {value}',
  },
  unpin: {
    de: 'Zurück zur Formel',
    en: 'Back to the formula',
    fr: 'Revenir à la formule',
  },
  legendComputed: { de: 'berechnet', en: 'computed', fr: 'calculé' },
  legendPinned: {
    de: 'von Hand gesetzt, ↺ zurück zur Formel',
    en: 'set by hand, ↺ back to the formula',
    fr: 'saisi à la main, ↺ revenir à la formule',
  },
  legendProposed: {
    de: 'Vorschlag von «Neu verteilen», +/− gegenüber gespeichert',
    en: 'proposed by “Distribute again”, +/− against what is saved',
    fr: 'proposé par « Répartir à nouveau », +/− par rapport à l’enregistré',
  },
  noLeaders: {
    de: 'Für keinen Hof sind Leitende bekannt. Die Zahlen kommen aus dem Abgleich der Rechnungen mit der Cevi.DB; ohne sie kann nichts verteilt werden.',
    en: 'No Hof has known leaders. The counts come from the billing sync with Cevi.DB; without them nothing can be distributed.',
    fr: 'Aucun Hof n’a de responsables connus. Les nombres viennent de la synchronisation de la facturation avec la Cevi.DB ; sans eux rien ne peut être réparti.',
  },
} satisfies Record<string, StaticTranslationString>;

const cellKey = (hofId: string, day: CampDay): string => `${hofId} ${day}`;

/** The weekday and the date of a day, which its column heading sets on two lines. */
const dayHeading = (locale: Locale, day: CampDay): [string, string] => {
  const date = new Date(`${day}T12:00:00Z`);
  const format = (options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat(`${locale}-CH`, { ...options, timeZone: 'UTC' }).format(date);
  return [format({ weekday: 'short' }), format({ day: '2-digit', month: '2-digit' })];
};

const dayLabel = (locale: Locale, day: CampDay): string =>
  new Intl.DateTimeFormat(`${locale}-CH`, {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00Z`));

/** A cell's number, `null` for empty, `undefined` for something that is no quota. */
const parseSlots = (text: string): number | null | undefined => {
  if (text.trim() === '') return null;
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 && value <= 999 ? value : undefined;
};

/** A cell as the page holds it until "Speichern". */
interface CellEdit {
  text: string;
  pinned: boolean;
  /** put there by "Neu verteilen", shown with how far it moved from what is saved */
  proposed: boolean;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? Math.round(value) : min));

// The three states of a cell. They differ in weight and line as well as in colour, so they stay
// apart in dark mode and for people who see colours differently.
const COMPUTED_CELL = 'border-solid border-(--theme-elevation-150) bg-(--theme-input-bg)';
const PINNED_CELL =
  'border-solid border-(--theme-elevation-800) bg-(--theme-elevation-100) font-bold';
const PROPOSED_CELL = 'border-dashed border-(--theme-warning-500) bg-(--theme-warning-100)';

const LegendItem: React.FC<{ cell: string; children: React.ReactNode }> = ({ cell, children }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className={cn('inline-block h-4 w-6 shrink-0 rounded-sm border', cell)} />
    {children}
  </span>
);

/** One setting of the distribution: its name, the control and what it does. */
const Setting: React.FC<{
  id: string;
  label: string;
  hint: string;
  children: React.ReactNode;
}> = ({ id, label, hint, children }) => (
  <div>
    <FieldLabel htmlFor={id} label={label} />
    {children}
    <p className="mt-1 mb-0 text-xs text-(--theme-elevation-600)">{hint}</p>
  </div>
);

/** A percentage, in the look of Payload's number field. */
const PercentInput: React.FC<{
  id: string;
  min: number;
  max: number;
  value: number;
  unit: string;
  onChange: (value: number) => void;
}> = ({ id, min, max, value, unit, onChange }) => (
  <div className="field-type number flex items-center gap-2">
    <input
      id={id}
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={(event) => onChange(clamp(Number(event.target.value), min, max))}
      className="w-24! tabular-nums"
    />
    {unit}
  </div>
);

/**
 * The grid of the Schicht-Kontingente: one row per Hof, one column per day with a Schichteinsatz.
 * "Neu verteilen" spreads each day's places over the Höfe by their Leitende and shows the result
 * as a preview; a cell typed in by hand is pinned and stays when it runs again. Nothing counts
 * until "Speichern", an imported workbook included.
 */
export const HofShiftQuotaGrid: React.FC<{ initialGrid: QuotaGrid; locale: Locale }> = ({
  initialGrid,
  locale,
}) => {
  const [grid, setGrid] = useState(initialGrid);
  const [edits, setEdits] = useState<Map<string, CellEdit>>(new Map());
  const [settings, setSettings] = useState<QuotaDistributionSettings>(initialGrid.settings);
  const [distributed, setDistributed] = useState(false);
  const [search, setSearch] = useState('');
  const [quartier, setQuartier] = useState('');
  const [saving, setSaving] = useState(false);
  const [importProblems, setImportProblems] = useState<QuotaImport | undefined>();
  const fileInput = useRef<HTMLInputElement>(null);

  const quartiere = useMemo(
    () =>
      [
        ...new Set(grid.hoefe.flatMap((hof) => (hof.quartier === undefined ? [] : [hof.quartier]))),
      ].toSorted((a, b) => a.localeCompare(b, 'de')),
    [grid.hoefe],
  );

  const savedOf = (hofId: string, day: CampDay): number | null => grid.quotas[hofId]?.[day] ?? null;
  const savedPinned = (hofId: string, day: CampDay): boolean =>
    grid.pinned[hofId]?.[day] !== undefined;
  const valueOf = (hofId: string, day: CampDay): number | null => {
    const edit = edits.get(cellKey(hofId, day));
    return edit === undefined ? savedOf(hofId, day) : (parseSlots(edit.text) ?? null);
  };
  const isPinned = (hofId: string, day: CampDay): boolean =>
    edits.get(cellKey(hofId, day))?.pinned ?? savedPinned(hofId, day);

  const visibleHoefe = grid.hoefe.filter(
    (hof) =>
      (quartier === '' || hof.quartier === quartier) &&
      hof.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const sumOfDay = (day: CampDay): number =>
    grid.hoefe.reduce((sum, hof) => sum + (valueOf(hof.id, day) ?? 0), 0);

  const changes: QuotaChange[] = [...edits].flatMap(([key, edit]) => {
    const [hofId = '', day = ''] = key.split(' ');
    const slots = parseSlots(edit.text);
    if (slots === undefined) return [];
    const unchanged = slots === savedOf(hofId, day) && edit.pinned === savedPinned(hofId, day);
    return unchanged ? [] : [{ hofId, day, slots, pinned: edit.pinned }];
  });
  const hasInvalidEdit = [...edits.values()].some((edit) => parseSlots(edit.text) === undefined);
  const proposedCells = [...edits].filter(([, edit]) => edit.proposed);
  const proposedHoefe = new Set(proposedCells.map(([key]) => key.split(' ')[0]));
  const hasLeaders = grid.hoefe.some((hof) => hof.leaders > 0);

  const distribute = (): void => {
    const pinned: Record<string, Record<CampDay, number>> = {};
    for (const hof of grid.hoefe) {
      for (const day of grid.days) {
        if (!isPinned(hof.id, day)) continue;
        (pinned[hof.id] ??= {})[day] = valueOf(hof.id, day) ?? 0;
      }
    }
    const result = distributeQuotas({
      days: grid.days,
      hoefe: grid.hoefe,
      placesPerDay: grid.placesPerDay,
      pinned,
      settings,
    });
    setEdits((current) => {
      const next = new Map(current);
      for (const hof of grid.hoefe) {
        for (const day of grid.days) {
          const key = cellKey(hof.id, day);
          if (isPinned(hof.id, day)) continue;
          const value = result[hof.id]?.[day] ?? 0;
          if (value === savedOf(hof.id, day) && !savedPinned(hof.id, day)) next.delete(key);
          else next.set(key, { text: String(value), pinned: false, proposed: true });
        }
      }
      return next;
    });
    setDistributed(true);
  };

  const discardProposal = (): void => {
    setEdits((current) => new Map([...current].filter(([, edit]) => !edit.proposed)));
    setDistributed(false);
  };

  const save = async (): Promise<void> => {
    // the grid stays editable while saving; a cell changed meanwhile was not sent and stays
    const submitted = edits;
    setSaving(true);
    try {
      const response = await fetch('/api/helper-shifts/quotas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ changes, ...(distributed ? { settings } : {}) }),
      });
      if (!response.ok) throw new Error(`saving failed with ${String(response.status)}`);
      const saved = (await response.json()) as QuotaGrid;
      setGrid(saved);
      setSettings(saved.settings);
      setEdits(
        (current) => new Map([...current].filter(([key, edit]) => submitted.get(key) !== edit)),
      );
      setDistributed(false);
      setImportProblems(undefined);
      toast.success(texts.saved[locale]);
    } catch (error) {
      console.error('Saving the shift quotas failed', error);
      toast.error(texts.saveFailed[locale]);
    } finally {
      setSaving(false);
    }
  };

  const importWorkbook = async (file: File): Promise<void> => {
    try {
      const response = await fetch('/api/helper-shifts/quotas/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: await file.arrayBuffer(),
      });
      if (!response.ok) throw new Error(`import failed with ${String(response.status)}`);
      const result = (await response.json()) as QuotaImport;
      setEdits((current) => {
        const next = new Map(current);
        for (const change of result.changes) {
          next.set(cellKey(change.hofId, change.day), {
            text: change.slots === null ? '' : String(change.slots),
            pinned: change.pinned,
            proposed: false,
          });
        }
        return next;
      });
      setImportProblems(
        result.unknownHoefe.length + result.invalidCells.length + result.unknownDays.length > 0
          ? result
          : undefined,
      );
      toast.info(texts.importDone[locale]);
    } catch (error) {
      console.error('Importing the shift quotas failed', error);
      toast.error(texts.importFailed[locale]);
    }
  };

  const quartierOptions = [
    { value: '', label: texts.allQuartiere[locale] },
    ...quartiere.map((name) => ({ value: name, label: name })),
  ];
  const handleQuartier = (option: ReactSelectOption | ReactSelectOption[] | null): void => {
    const picked = Array.isArray(option) ? option[0] : (option ?? undefined);
    setQuartier(typeof picked?.value === 'string' ? picked.value : '');
  };

  const cellClass = 'border-0 border-b border-solid border-(--theme-elevation-100) px-2 py-1';
  // lines a day's heading and sums up with the numbers in the inputs of its column
  const dayClass = 'pl-[17px]';
  const headClass = cn(
    cellClass,
    'z-2 border-(--theme-elevation-150) bg-(--theme-elevation-0) py-2 text-left align-bottom font-normal text-(--theme-elevation-600) md:sticky md:top-0',
  );
  const footClass = cn(cellClass, 'bg-(--theme-elevation-50) py-1.5 tabular-nums');
  // the Hof stays in view while the days scroll sideways
  const stickyClass = 'sticky left-0 z-1 pl-5';
  const cornerClass = cn(headClass, 'sticky left-0 z-3 pl-5');

  return (
    <div className="flex flex-col gap-6 text-sm">
      {grid.shiftsWithoutPlaces.length > 0 && (
        <Banner type="error" className="mb-0!">
          <p className="m-0">{texts.withoutPlaces[locale]}</p>
          <ul className="m-0 mt-1 pl-5">
            {grid.shiftsWithoutPlaces.map((shift) => (
              <li key={shift.id}>
                <a href={`/admin/collections/helper-shifts/${shift.id}`}>
                  {shift.title}, {dayLabel(locale, shift.day)} {shift.time}
                </a>
              </li>
            ))}
          </ul>
        </Banner>
      )}

      {grid.days.length > 0 && (
        <Collapsible
          className="shadow-sm"
          initCollapsed={Object.keys(initialGrid.quotas).length > 0}
          header={<span className="font-semibold">{texts.distribution[locale]}</span>}
        >
          {!hasLeaders && <Banner type="info">{texts.noLeaders[locale]}</Banner>}
          <div className="grid items-start gap-x-8 gap-y-5 md:grid-cols-3">
            <Setting
              id="shift-quota-coverage"
              label={texts.coverage[locale]}
              hint={texts.coverageHint[locale]}
            >
              <PercentInput
                id="shift-quota-coverage"
                min={10}
                max={300}
                value={settings.coveragePercent}
                unit={texts.coverageUnit[locale]}
                onChange={(coveragePercent) =>
                  setSettings((current) => ({ ...current, coveragePercent }))
                }
              />
            </Setting>
            <Setting
              id="shift-quota-weighting"
              label={texts.weighting[locale]}
              hint={texts.weightingHint[locale]}
            >
              <div className="flex h-10 flex-col justify-center">
                <input
                  id="shift-quota-weighting"
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={settings.weightingPercent}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      weightingPercent: clamp(Number(event.target.value), 0, 100),
                    }))
                  }
                  className="m-0 w-full accent-(--theme-elevation-800)"
                />
                <span className="flex justify-between text-xs">
                  <span>{texts.evenedOut[locale]}</span>
                  <span>{texts.proportional[locale]}</span>
                </span>
              </div>
            </Setting>
            <Setting
              id="shift-quota-max-per-day"
              label={texts.maxPerDay[locale]}
              hint={texts.maxPerDayHint[locale]}
            >
              <PercentInput
                id="shift-quota-max-per-day"
                min={1}
                max={100}
                value={settings.maxPerDayPercent}
                unit={texts.maxPerDayUnit[locale]}
                onChange={(maxPerDayPercent) =>
                  setSettings((current) => ({ ...current, maxPerDayPercent }))
                }
              />
            </Setting>
          </div>
          <Button
            buttonStyle="pill"
            size="small"
            margin={false}
            className="mt-5"
            disabled={!hasLeaders}
            icon={<Shuffle className="size-4" />}
            iconPosition="left"
            onClick={distribute}
          >
            {texts.distribute[locale]}
          </Button>
        </Collapsible>
      )}

      <div>
        <div className="mb-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_18rem]">
          <TextInput
            path="shift-quota-search"
            placeholder={texts.search[locale]}
            value={search}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
          />
          <div>
            <label htmlFor="shift-quota-quartier" className="sr-only">
              {texts.quartier[locale]}
            </label>
            <ReactSelect
              inputId="shift-quota-quartier"
              isClearable={false}
              options={quartierOptions}
              value={{
                value: quartier,
                label: quartier === '' ? texts.allQuartiere[locale] : quartier,
              }}
              onChange={handleQuartier}
            />
          </div>
        </div>

        <section className="overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-3">
            <h2 className="m-0 mr-auto text-lg font-semibold max-sm:w-full">
              {texts.quotas[locale]}
            </h2>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file !== undefined) void importWorkbook(file);
                event.target.value = '';
              }}
            />
            <Button
              buttonStyle="pill"
              size="small"
              margin={false}
              icon={<Upload className="size-4" />}
              iconPosition="left"
              onClick={() => fileInput.current?.click()}
            >
              {texts.import[locale]}
            </Button>
            <Button
              buttonStyle="pill"
              size="small"
              margin={false}
              el="anchor"
              url="/api/helper-shifts/quotas/export"
              newTab
              icon={<Download className="size-4" />}
              iconPosition="left"
            >
              {texts.export[locale]}
            </Button>
            <Button
              buttonStyle="primary"
              size="small"
              margin={false}
              disabled={saving || changes.length === 0 || hasInvalidEdit}
              onClick={() => void save()}
            >
              {changes.length > 0
                ? `${texts.save[locale]} (${String(changes.length)})`
                : texts.save[locale]}
            </Button>
          </div>

          {importProblems !== undefined && (
            <Banner type="error" className="m-3!">
              {importProblems.unknownHoefe.length > 0 && (
                <p className="m-0">
                  {texts.unknownHoefe[locale]} {importProblems.unknownHoefe.join(', ')}
                </p>
              )}
              {importProblems.unknownDays.length > 0 && (
                <p className="m-0">
                  {texts.unknownDays[locale]} {importProblems.unknownDays.join(', ')}
                </p>
              )}
              {importProblems.invalidCells.length > 0 && (
                <p className="m-0">
                  {texts.invalidCells[locale]} {importProblems.invalidCells.join('; ')}
                </p>
              )}
            </Banner>
          )}

          {distributed && (
            <Banner type={proposedCells.length > 0 ? 'info' : 'success'} className="m-3!">
              <span className="flex flex-wrap items-center gap-3">
                <span className="min-w-64 flex-1">
                  {proposedCells.length > 0
                    ? texts.preview[locale]
                        .replace('{cells}', String(proposedCells.length))
                        .replace('{hoefe}', String(proposedHoefe.size))
                    : texts.previewNone[locale]}
                </span>
                {proposedCells.length > 0 && (
                  <Button
                    buttonStyle="secondary"
                    size="small"
                    margin={false}
                    onClick={discardProposal}
                  >
                    {texts.discard[locale]}
                  </Button>
                )}
              </span>
            </Banner>
          )}

          {grid.days.length === 0 ? (
            <p className="m-0 px-5 py-4">{texts.noDays[locale]}</p>
          ) : (
            <>
              <p className="m-0 flex flex-wrap items-center gap-x-5 gap-y-1 border-0 border-b border-solid border-(--theme-elevation-150) px-5 py-2 text-xs text-(--theme-elevation-600)">
                <LegendItem cell={COMPUTED_CELL}>{texts.legendComputed[locale]}</LegendItem>
                <LegendItem cell={PINNED_CELL}>{texts.legendPinned[locale]}</LegendItem>
                <LegendItem cell={PROPOSED_CELL}>{texts.legendProposed[locale]}</LegendItem>
                <span className="max-md:hidden">{texts.keyboardHint[locale]}</span>
              </p>
              {/* the scroll padding keeps a cell reached with the keyboard clear of the fixed parts */}
              <div className="scroll-pt-14 scroll-pb-36 scroll-pl-44 overflow-auto md:max-h-[75vh]">
                <table className="w-full border-separate border-spacing-0">
                  <thead>
                    <tr>
                      <th className={cornerClass}>{texts.hof[locale]}</th>
                      <th className={cn(headClass, 'text-right')}>{texts.leaders[locale]}</th>
                      {grid.days.map((day) => {
                        const [weekday, date] = dayHeading(locale, day);
                        return (
                          <th key={day} className={cn(headClass, dayClass)}>
                            <span className="block text-xs">{weekday}</span>{' '}
                            <span className="block font-semibold text-(--theme-text)">{date}</span>
                          </th>
                        );
                      })}
                      <th className={cn(headClass, 'text-right')}>{texts.total[locale]}</th>
                      <th
                        className={cn(headClass, 'pr-5 text-right')}
                        title={texts.shareHint[locale]}
                      >
                        {texts.share[locale]}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleHoefe.length === 0 && (
                      <tr>
                        <td className={cn(cellClass, 'px-5 py-4')} colSpan={grid.days.length + 4}>
                          {texts.searchNothing[locale]}
                        </td>
                      </tr>
                    )}
                    {visibleHoefe.map((hof) => {
                      const total = grid.days.reduce(
                        (sum, day) => sum + (valueOf(hof.id, day) ?? 0),
                        0,
                      );
                      return (
                        <tr key={hof.id} className="group">
                          <td
                            className={cn(
                              cellClass,
                              stickyClass,
                              'bg-(--theme-elevation-0) leading-tight whitespace-nowrap group-focus-within:bg-(--theme-elevation-50) group-hover:bg-(--theme-elevation-50)',
                            )}
                          >
                            <span className="block font-semibold">{hof.name}</span>
                            <span className="block text-xs text-(--theme-elevation-600)">
                              {hof.quartier ?? '–'}
                            </span>
                          </td>
                          <td
                            className={cn(
                              cellClass,
                              'text-right text-(--theme-elevation-600) tabular-nums',
                            )}
                          >
                            {hof.leaders}
                          </td>
                          {grid.days.map((day) => {
                            const key = cellKey(hof.id, day);
                            const edit = edits.get(key);
                            const saved = savedOf(hof.id, day);
                            const text = edit?.text ?? (saved === null ? '' : String(saved));
                            const pinned = isPinned(hof.id, day);
                            const isInvalid = parseSlots(text) === undefined;
                            const proposed = edit?.proposed === true;
                            // a cell that was empty has nothing to compare with; the fill says enough
                            const change =
                              proposed && saved !== null ? (parseSlots(text) ?? saved) - saved : 0;
                            return (
                              <td key={day} className={cellClass}>
                                <span className="relative flex">
                                  <input
                                    inputMode="numeric"
                                    aria-label={
                                      change === 0
                                        ? `${hof.name}, ${dayLabel(locale, day)}`
                                        : `${hof.name}, ${dayLabel(locale, day)}, ${texts.savedValue[locale].replace('{value}', String(saved))}`
                                    }
                                    value={text}
                                    onKeyDown={moveBetweenTableCells}
                                    onChange={(event) => {
                                      const { value } = event.target;
                                      // typed in by hand: "Neu verteilen" keeps it from now on
                                      setEdits((current) =>
                                        new Map(current).set(key, {
                                          text: value,
                                          pinned: true,
                                          proposed: false,
                                        }),
                                      );
                                    }}
                                    className={cn(
                                      'h-8 w-0 min-w-14 grow rounded-(--style-radius-s) border px-2 text-(--theme-text) tabular-nums focus:outline-2 focus:outline-offset-0 focus:outline-(--theme-elevation-800)',
                                      COMPUTED_CELL,
                                      pinned && cn(PINNED_CELL, 'pr-6'),
                                      proposed && PROPOSED_CELL,
                                      change !== 0 && 'pr-7',
                                      isInvalid &&
                                        'border-(--theme-error-500) bg-(--theme-error-100)',
                                    )}
                                  />
                                  {pinned && (
                                    <button
                                      type="button"
                                      title={texts.unpin[locale]}
                                      aria-label={`${texts.unpin[locale]}: ${hof.name}, ${dayLabel(locale, day)}`}
                                      className="absolute inset-y-0 right-0 flex w-6 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-(--theme-elevation-600) hover:text-(--theme-text)"
                                      onClick={() =>
                                        setEdits((current) =>
                                          new Map(current).set(key, {
                                            text,
                                            pinned: false,
                                            proposed: false,
                                          }),
                                        )
                                      }
                                    >
                                      <RotateCcw className="size-3" aria-hidden="true" />
                                    </button>
                                  )}
                                  {change !== 0 && (
                                    <span
                                      title={texts.savedValue[locale].replace(
                                        '{value}',
                                        String(saved),
                                      )}
                                      className="absolute top-1/2 right-1.5 -translate-y-1/2 text-xs text-(--theme-warning-750) tabular-nums"
                                    >
                                      {change > 0 ? `+${String(change)}` : `−${String(-change)}`}
                                    </span>
                                  )}
                                </span>
                              </td>
                            );
                          })}
                          <td className={cn(cellClass, 'text-right font-semibold tabular-nums')}>
                            {total}
                          </td>
                          <td
                            className={cn(
                              cellClass,
                              'pr-5 text-right whitespace-nowrap text-(--theme-elevation-600) tabular-nums',
                            )}
                          >
                            {hof.leaders > 0
                              ? `${String(Math.round((100 * total) / hof.leaders))} %`
                              : '–'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="z-2 md:sticky md:bottom-0">
                    <tr>
                      <td className={cn(footClass, stickyClass, 'font-semibold')} colSpan={2}>
                        {texts.places[locale]}
                      </td>
                      {grid.days.map((day) => (
                        <td key={day} className={cn(footClass, dayClass, 'font-semibold')}>
                          {grid.placesPerDay[day] ?? 0}
                        </td>
                      ))}
                      <td className={footClass} colSpan={2} />
                    </tr>
                    <tr>
                      <td className={cn(footClass, stickyClass, 'font-semibold')} colSpan={2}>
                        {texts.sumQuotas[locale]}
                      </td>
                      {grid.days.map((day) => (
                        <td key={day} className={cn(footClass, dayClass, 'font-semibold')}>
                          {sumOfDay(day)}
                        </td>
                      ))}
                      <td className={footClass} colSpan={2} />
                    </tr>
                    <tr>
                      <td
                        className={cn(footClass, stickyClass, 'text-(--theme-elevation-600)')}
                        colSpan={2}
                        title={texts.openPlacesHint[locale]}
                      >
                        {texts.openPlaces[locale]}
                      </td>
                      {grid.days.map((day) => {
                        const open = (grid.placesPerDay[day] ?? 0) - sumOfDay(day);
                        return (
                          <td
                            key={day}
                            className={cn(
                              footClass,
                              dayClass,
                              'font-semibold',
                              open > 0 ? 'text-(--theme-error-500)' : 'text-(--theme-success-500)',
                            )}
                            title={open > 0 ? texts.openPlacesHint[locale] : undefined}
                          >
                            {open > 0 ? (
                              <span className="inline-flex items-center gap-1">
                                {open}
                                <TriangleAlert
                                  className="size-3.5"
                                  aria-label={texts.openPlacesHint[locale]}
                                />
                              </span>
                            ) : (
                              '✓'
                            )}
                          </td>
                        );
                      })}
                      <td className={footClass} colSpan={2} />
                    </tr>
                    <tr>
                      <td
                        className={cn(
                          footClass,
                          stickyClass,
                          'border-b-0 text-(--theme-elevation-600)',
                        )}
                        colSpan={2}
                      >
                        {texts.enrolled[locale]}
                      </td>
                      {grid.days.map((day) => (
                        <td
                          key={day}
                          className={cn(
                            footClass,
                            dayClass,
                            'border-b-0 text-(--theme-elevation-600)',
                          )}
                        >
                          {grid.enrolledPerDay[day] ?? 0}
                        </td>
                      ))}
                      <td className={cn(footClass, 'border-b-0')} colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
